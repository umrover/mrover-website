import { useMemo } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRANCHES } from "@/data/subteams";
import { useMission, type MarkId } from "./mission";

export type LabelElements = Partial<Record<MarkId, HTMLElement | null>>;

const SUBTEAM_NAMES = new Map(BRANCHES.flatMap(({ subteams }) => subteams.map(({ id, name }) => [id, name] as const)));

interface LabelSpec {
  id: MarkId;
  text: string;
  href?: string;
}

const part = (id: Extract<MarkId, `part:${string}`>): LabelSpec => {
  const subteam = id.slice("part:".length);
  return { id, text: SUBTEAM_NAMES.get(subteam) ?? subteam, href: `#${subteam}` };
};

const LABELS: LabelSpec[] = [
  part("part:mobility"),
  part("part:chassis"),
  part("part:robotic-arm"),
  part("part:science-payload"),
  part("part:astrobiology"),
  part("part:power"),
  part("part:embedded-hardware"),
  part("part:communications"),
  part("part:localization"),
  part("part:perception"),
  part("part:drone"),
  { id: "fix", text: "" },
  { id: "bottle", text: "" },
  { id: "mallet", text: "" },
  { id: "tag", text: "" },
  { id: "bca", text: "BCA" },
  { id: "griess", text: "Griess" },
  { id: "waypoint", text: "Waypoint" },
  { id: "command", text: "BMCTargetCmd" },
  { id: "state", text: "BMCMotorState" },
];

const ACCENT_BY_SUBTEAM = new Map(
  BRANCHES.flatMap(({ accent, subteams }) => subteams.map(({ id }) => [id, accent] as const)),
);

// Duplicates of the chapter list for sighted users, so they stay out of the tab order.
export function MissionLabels({ elements }: { elements: RefObject<LabelElements> }) {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      {LABELS.map(({ id, text, href }) => {
        const Tag = href ? "a" : "span";
        return (
          <Tag
            key={id}
            href={href}
            tabIndex={href ? -1 : undefined}
            ref={(element: HTMLElement | null) => {
              elements.current[id] = element;
            }}
            className="mission-label"
            style={{ visibility: "hidden", borderColor: ACCENT_BY_SUBTEAM.get(id.slice("part:".length)) ?? "#90CAF9" }}
          >
            {text}
          </Tag>
        );
      })}
    </div>
  );
}

const LABEL_LIFT = 34;
const LABEL_HEIGHT = 30;
const HEADER_BOTTOM = 96;

export function LabelProjector({ elements }: { elements: RefObject<LabelElements> }) {
  const mission = useMission();
  const projected = useMemo(() => new THREE.Vector3(), []);
  const placed = useMemo<{ x: number; y: number; width: number }[]>(() => [], []);

  useFrame(({ camera, size }) => {
    placed.length = 0;
    for (const { id } of LABELS) {
      const element = elements.current[id];
      if (!element) continue;
      const mark = mission.marks[id];
      projected.copy(mark.point).project(camera);
      const isShown = mark.opacity > 0.01 && projected.z < 1;
      element.style.visibility = isShown ? "visible" : "hidden";
      if (!isShown) continue;
      if (mark.text !== undefined && element.textContent !== mark.text) element.textContent = mark.text;
      const width = element.offsetWidth;
      const margin = width / 2 + 8;
      const x = THREE.MathUtils.clamp((projected.x * 0.5 + 0.5) * size.width, margin, size.width - margin);
      let y = (0.5 - projected.y * 0.5) * size.height;
      const anchorY = y;
      y = Math.max(y, 102 + LABEL_LIFT);
      for (let i = 0; i < placed.length; i++) {
        const other = placed[i];
        if (Math.abs(other.x - x) < (other.width + width) / 2 + 6 && Math.abs(other.y - y) < LABEL_HEIGHT) {
          y = other.y - LABEL_HEIGHT;
          i = -1;
        }
      }
      placed.push({ x, y, width });
      element.style.opacity = String(y - LABEL_LIFT < HEADER_BOTTOM ? 0 : mark.opacity);
      element.style.transform = `translate(${x}px, ${y - LABEL_LIFT}px) translate(-50%, -100%)`;
      element.style.setProperty("--leader", `${Math.max(0, anchorY - y + LABEL_LIFT)}px`);
    }
  });
  return null;
}
