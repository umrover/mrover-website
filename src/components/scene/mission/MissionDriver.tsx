import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { GuiHandle } from "@/components/scene/basestation/BaseStationGui";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import { toWorld, useMission } from "./mission";
import { routePose } from "./missionWorld";
import {
  cameraTimeline,
  CHAPTERS,
  deliver,
  distanceOf,
  frameTimeline,
  readKnots,
  sceneTimeline,
  scrollKnots,
  shotDistance,
  type Chapter,
  type Region,
  type Stop,
} from "./shots";

const MAX_STEP = 1 / 20;
const SLOW_FRAME = 1 / 45;
const TEXT_IN = [-0.3, -0.08];
const TEXT_OUT = [0.1, 0.27];
// Gone before it scrolls up over the base station screen.
const TEXT_OUT_UNDER_PANEL = [0.03, 0.1];
const LOCK_IN = [-0.17, -0.04];
const LOCK_OUT = [0.05, 0.16];
const HEADER = 72;
const COPY_MARGIN = 64;

interface DriverProps {
  stage: RefObject<HTMLDivElement | null>;
  panel: RefObject<HTMLDivElement | null>;
  gui: RefObject<GuiHandle | null>;
  shade: RefObject<HTMLDivElement | null>;
  corners: RefObject<HTMLDivElement | null>;
  focus: THREE.Vector3;
  onChapter: (index: number) => void;
  onSlow: () => void;
}

interface ChapterElement {
  stop: Stop;
  copyHeight: number;
  copy: HTMLElement | null;
}

function measureChapters(): ChapterElement[] {
  return CHAPTERS.map(({ id }) => {
    const element = document.querySelector<HTMLElement>(`[data-chapter="${id}"]`);
    if (!element) throw new Error(`about.astro has no section for the ${id} chapter`);
    const { top, height } = element.getBoundingClientRect();
    const copy = element.querySelector<HTMLElement>("[data-copy]");
    const pin = element.querySelector<HTMLElement>(".chapter-pin");
    const held = pin ? height - pin.offsetHeight - 2 * parseFloat(getComputedStyle(element).paddingTop) : 0;
    const middle = top + window.scrollY + height / 2;
    return { stop: { from: middle - held / 2, to: middle + held / 2 }, copy, copyHeight: copy?.offsetHeight ?? 0 };
  });
}

// Offsets ignore the slide-in animation, so the camera does not chase the panel.
function restingRegion(panel: HTMLElement, stage: HTMLElement, stageWidth: number, stageHeight: number): Region {
  let left = 0;
  let top = 0;
  for (let box: Element | null = panel; box instanceof HTMLElement && box !== stage; box = box.offsetParent) {
    left += box.offsetLeft;
    top += box.offsetTop;
  }
  return {
    x: (left + panel.offsetWidth / 2) / stageWidth,
    y: (top + panel.offsetHeight / 2) / stageHeight,
    width: panel.offsetWidth / stageWidth,
    height: panel.offsetHeight / stageHeight,
  };
}

export function MissionDriver({ stage, panel, gui, shade, corners, focus, onChapter, onSlow }: DriverProps) {
  const mission = useMission();
  const chapters = useRef<ChapterElement[]>([]);
  const knots = useRef<ReturnType<typeof scrollKnots>>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const eased = useRef({ x: 0, y: 0, scroll: -1, speed: 0, frame: 1 / 60, delivered: 0 });

  useEffect(() => {
    const measure = (): void => {
      chapters.current = measureChapters();
      knots.current = scrollKnots(chapters.current.map(({ stop }) => stop));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    const onPointerMove = (event: PointerEvent): void => {
      pointer.current = { x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 };
    };
    const followsPointer = window.matchMedia("(pointer: fine)").matches;
    if (followsPointer) window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  useFrame(({ camera, size }, rawDelta) => {
    if (chapters.current.length === 0 || !(camera instanceof THREE.PerspectiveCamera)) return;
    const delta = Math.min(rawDelta, MAX_STEP);
    const state = eased.current;
    if (rawDelta < 0.2) {
      state.frame = THREE.MathUtils.lerp(state.frame, rawDelta, 0.02);
      if (state.frame > SLOW_FRAME) {
        state.frame = 1 / 60;
        onSlow();
      }
    }

    const jumped = state.scroll < 0 || Math.abs(window.scrollY - state.scroll) > size.height * 2;
    state.scroll = jumped ? window.scrollY : THREE.MathUtils.damp(state.scroll, window.scrollY, 14, delta);
    const { position, turn } = readKnots(state.scroll + size.height / 2, knots.current);
    const timeline = sceneTimeline(position);
    mission.timeline = timeline;
    onChapter(Math.round(position));

    state.delivered = deliver(state.delivered, timeline, delta);
    const distance = distanceOf(timeline) + state.delivered;
    const speed = delta > 0 && !jumped ? Math.abs(distance - mission.distance) / delta : 0;
    state.speed = THREE.MathUtils.damp(state.speed, Math.min(speed, 2), 5, delta);
    mission.distance = distance;
    mission.pose = routePose(distance);
    mission.seconds += delta;

    const isStacked = size.width < size.height;
    chapters.current.forEach(({ copy }, index) => {
      const offset = position - index;
      const arrived = THREE.MathUtils.smoothstep(offset, TEXT_IN[0], TEXT_IN[1]);
      const [outFrom, outTo] = isStacked && CHAPTERS[index].shot.region === "panel" ? TEXT_OUT_UNDER_PANEL : TEXT_OUT;
      const left = THREE.MathUtils.smoothstep(offset, outFrom, outTo);
      if (copy) copy.style.opacity = String(arrived * (1 - left));
    });

    if (corners.current) {
      const offset = position - Math.round(position);
      const locked =
        THREE.MathUtils.smoothstep(offset, LOCK_IN[0], LOCK_IN[1]) *
        (1 - THREE.MathUtils.smoothstep(offset, LOCK_OUT[0], LOCK_OUT[1]));
      corners.current.style.opacity = String(locked);
      corners.current.style.transform = `scale(${1 + 0.05 * (1 - locked)})`;
    }

    if (shade.current) {
      const index = Math.floor(position);
      const next = Math.min(index + 1, CHAPTERS.length - 1);
      const [from, to] = [chapters.current[index].copyHeight, chapters.current[next].copyHeight];
      const textHeight = THREE.MathUtils.lerp(from, to, position - index) + COPY_MARGIN;
      shade.current.style.transform = isStacked ? `translateY(${Math.round(window.innerHeight - textHeight)}px)` : "";
    }

    const panelRegion =
      panel.current && stage.current ? restingRegion(panel.current, stage.current, size.width, size.height) : null;
    const regionFor = ({ id, shot: { region: kind = "side", inWorld } }: Chapter): Region => {
      if (kind === "panel" && panelRegion) return { ...panelRegion, height: panelRegion.height * 0.92 };
      if (!isStacked) {
        return kind === "full"
          ? { x: 0.54, y: 0.52, width: 0.86, height: 0.84 }
          : { x: 0.68, y: 0.53, width: 0.56, height: 0.8 };
      }
      const copyHeight = chapters.current[CHAPTERS.findIndex((chapter) => chapter.id === id)].copyHeight;
      const top = HEADER / size.height;
      const free = THREE.MathUtils.clamp((window.innerHeight - copyHeight - COPY_MARGIN) / size.height - top, 0.2, 0.8);
      return { x: 0.5, y: top + free / 2, width: inWorld ? 0.72 : 0.94, height: free * 0.94 };
    };

    const framing = frameTimeline(
      cameraTimeline(timeline),
      ({ focus: [x, y, z], inWorld }) =>
        inWorld ? new THREE.Vector3(x, groundHeight(x, z) + y, z) : toWorld(mission, x, y, z),
      regionFor,
    );
    state.x = THREE.MathUtils.damp(state.x, pointer.current.x, 2.5, delta);
    state.y = THREE.MathUtils.damp(state.y, pointer.current.y, 2.5, delta);
    const azimuth = framing.azimuth + THREE.MathUtils.degToRad(turn) - state.x * 0.12;
    const elevation = framing.elevation + state.y * 0.08;
    const range = shotDistance(framing, size.width / size.height);
    focus.copy(framing.focus);
    mission.cameraDistance = range;
    camera.position.set(
      focus.x + range * Math.cos(azimuth) * Math.cos(elevation),
      focus.y + range * Math.sin(elevation),
      focus.z + range * Math.sin(azimuth) * Math.cos(elevation),
    );
    camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z) + 0.12);
    camera.lookAt(focus);
    camera.fov = framing.fov;
    const { region } = framing;
    // setViewOffset also refreshes the projection matrix.
    camera.setViewOffset(
      size.width,
      size.height,
      (0.5 - region.x) * size.width,
      (0.5 - region.y) * size.height,
      size.width,
      size.height,
    );
    camera.updateMatrixWorld();

    gui.current?.update(mission, state.speed, delta);
  }, -2);

  return null;
}
