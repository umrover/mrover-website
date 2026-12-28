import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { BRANCHES } from "@/data/subteams";
import { BaseStationGui, type GuiHandle } from "@/components/scene/basestation/BaseStationGui";
import { BaseStationView } from "@/components/scene/basestation/BaseStationView";
import { ErrorBoundary } from "@/components/scene/shared/ErrorBoundary";
import { useRenderLoop } from "@/components/scene/shared/useRenderLoop";
import { DepthScan } from "./layers/DepthScan";
import { Drone } from "./layers/Drone";
import { Landscape } from "./layers/Landscape";
import { PositionFix } from "./layers/PositionFix";
import { RadioLink } from "./layers/RadioLink";
import { Rocks } from "./layers/Rocks";
import { RoutePlan } from "./layers/RoutePlan";
import { createMission, MissionContext } from "./mission";
import { MissionDriver } from "./MissionDriver";
import { LabelProjector, MissionLabels, type LabelElements } from "./MissionLabels";
import { MissionRover } from "./rover/MissionRover";
import { CHAPTERS } from "./shots";
import { Warmup } from "./Warmup";

const JUMP_FADE_MS = 260;

// Long jumps would whip the camera through every chapter in between, so fade out, move, and fade back in.
function useChapterJumps(stage: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    let timer = 0;
    const onClick = (event: MouseEvent): void => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
      const target = link ? document.getElementById(link.hash.slice(1)) : null;
      if (!link || !target?.closest("[data-chapter]")) return;
      event.preventDefault();
      event.stopPropagation();
      const jump = (): void => {
        const top = target.getBoundingClientRect().top + window.scrollY;
        if (window.siteLenis) window.siteLenis.scrollTo(top, { immediate: true });
        else window.scrollTo({ top, behavior: "instant" });
        history.pushState(null, "", link.hash);
        target.focus({ preventScroll: true });
        if (stage.current) stage.current.style.opacity = "";
      };
      window.clearTimeout(timer);
      if (!stage.current) return jump();
      stage.current.style.opacity = "0";
      timer = window.setTimeout(jump, JUMP_FADE_MS);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [stage]);
}

function ChapterRail({ active }: { active: string }) {
  return (
    <nav
      aria-label="Subteams"
      className="pointer-events-auto absolute top-1/2 right-6 hidden -translate-y-1/2 flex-col gap-3 [@media(orientation:landscape)_and_(height>=36rem)]:flex"
    >
      {BRANCHES.map(({ id: branchId, accent, subteams }) => (
        <ul key={branchId} className="flex flex-col">
          {subteams.map(({ id, name }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={id === active ? "true" : undefined}
                className="rail-link"
                style={{ color: accent }}
              >
                <span className="rail-name">{name}</span>
              </a>
            </li>
          ))}
        </ul>
      ))}
    </nav>
  );
}

export function MissionStage() {
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const gui = useRef<GuiHandle>(null);
  const shade = useRef<HTMLDivElement>(null);
  const corners = useRef<HTMLDivElement>(null);
  const labels = useRef<LabelElements>({});
  const [active, setActive] = useState(0);
  const [isRoverReady, setRoverReady] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const [resolution, setResolution] = useState(() => Math.min(window.devicePixelRatio, 1.75));
  const lowerResolution = useCallback(() => setResolution((current) => Math.max(1, current * 0.8)), []);
  const markRoverReady = useCallback(() => setRoverReady(true), []);
  const markFailed = useCallback(() => setFailed(true), []);
  const frameloop = useRenderLoop(stage);
  const mission = useMemo(() => createMission(), []);
  const focus = useMemo(() => new THREE.Vector3(), []);
  useChapterJumps(stage);

  return (
    <div className="scene-enter absolute inset-0">
      <div ref={stage} className="absolute inset-0 transition-opacity duration-200" aria-hidden="true">
        <div className="absolute inset-0">
          <ErrorBoundary onError={markFailed}>
            <Canvas
              flat
              dpr={resolution}
              frameloop={frameloop}
              camera={{ fov: 30, near: 0.05, far: 220 }}
              gl={{ powerPreference: "high-performance" }}
            >
              <MissionContext value={mission}>
                <MissionDriver
                  stage={stage}
                  panel={panel}
                  gui={gui}
                  shade={shade}
                  corners={corners}
                  focus={focus}
                  onChapter={setActive}
                  onSlow={lowerResolution}
                />
                <Landscape focus={focus} />
                <Rocks />
                <RadioLink />
                <PositionFix />
                <RoutePlan />
                {(isRoverReady ? [MissionRover, DepthScan, Drone] : [MissionRover]).map((Layer) => (
                  <ErrorBoundary key={Layer.name} onError={markFailed}>
                    <Suspense fallback={null}>
                      <Layer />
                      <Warmup onReady={markRoverReady} />
                    </Suspense>
                  </ErrorBoundary>
                ))}
                <BaseStationView stage={stage} panel={panel} />
                <LabelProjector elements={labels} />
              </MissionContext>
            </Canvas>
          </ErrorBoundary>
        </div>
        <div
          ref={shade}
          className="stage-shade absolute inset-0"
          data-full={CHAPTERS[active].shot.region === "full" || undefined}
        />
        <BaseStationGui handle={gui} panel={panel} />
        <MissionLabels elements={labels} />
        <div ref={corners} className="stage-corners" />
      </div>
      {!isRoverReady && !hasFailed && <p className="stage-status">Loading the rover</p>}
      <ChapterRail active={CHAPTERS[active].id} />
    </div>
  );
}
