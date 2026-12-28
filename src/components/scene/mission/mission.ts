import { createContext, useContext } from "react";
import * as THREE from "three";
import { BRANCHES } from "@/data/subteams";
import {
  applyCadMaterials,
  createCadMaterials,
  type CadLook,
  type CadMaterials,
} from "@/components/scene/shared/cadModel";
import type { RoutePose } from "./missionWorld";
import { CHAPTERS, presenceOf, type ChapterId, type Timeline } from "./shots";

interface Mark {
  point: THREE.Vector3;
  opacity: number;
  text?: string;
}

const MARK_IDS = [
  "part:mobility",
  "part:chassis",
  "part:robotic-arm",
  "part:science-payload",
  "part:astrobiology",
  "part:power",
  "part:embedded-hardware",
  "part:communications",
  "part:localization",
  "part:perception",
  "part:drone",
  "gps-left",
  "gps-right",
  "fix",
  "bottle",
  "mallet",
  "tag",
  "bca",
  "griess",
  "waypoint",
  "command",
  "state",
] as const;

export type MarkId = (typeof MARK_IDS)[number];

// Written once per frame by MissionDriver and read by every layer. It never triggers a React render.
export interface Mission {
  timeline: Timeline;
  distance: number;
  pose: RoutePose;
  height: number;
  tilt: THREE.Quaternion;
  seconds: number;
  cameraDistance: number;
  marks: Record<MarkId, Mark>;
}

export function createMission(): Mission {
  return {
    timeline: { position: 0 },
    distance: 0,
    pose: { x: 0, z: 0, yaw: 0 },
    height: 0,
    tilt: new THREE.Quaternion(),
    seconds: 0,
    cameraDistance: 5,
    marks: Object.fromEntries(MARK_IDS.map((id) => [id, { point: new THREE.Vector3(), opacity: 0 }])) as Record<
      MarkId,
      Mark
    >,
  };
}

export const MissionContext = createContext<Mission | null>(null);

export function useMission(): Mission {
  const mission = useContext(MissionContext);
  if (!mission) throw new Error("useMission needs a MissionContext provider");
  return mission;
}

export function toWorld({ pose, height, tilt }: Mission, x: number, y: number, z: number): THREE.Vector3 {
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  const local = new THREE.Vector3(x, y, z).applyQuaternion(tilt);
  return new THREE.Vector3(
    pose.x + local.x * cos + local.z * sin,
    height + local.y,
    pose.z - local.x * sin + local.z * cos,
  );
}

const BONE = new THREE.Color("#ffdcb8");
const FILL = new THREE.Color("#2a2422");
const RIM = new THREE.Color("#8fc1f0");

export const NEUTRAL_LOOK: CadLook = {
  fill: FILL,
  rim: RIM,
  line: BONE,
  lineOpacity: 0.42,
  light: new THREE.Vector3(-0.1, 0.65, 0.6),
  depthFade: [4, 7],
};

const ACCENTS = new Map(
  BRANCHES.flatMap(({ accent, subteams }) => subteams.map(({ id }) => [id, new THREE.Color(accent)] as const)),
);

export function accentOf(id: ChapterId): THREE.Color {
  return ACCENTS.get(id) ?? BONE;
}

export function dress(object: THREE.Object3D): CadMaterials {
  const materials = createCadMaterials(NEUTRAL_LOOK);
  applyCadMaterials(object, materials);
  return materials;
}

const UNFOCUSED: ReadonlySet<ChapterId> = new Set(["team", "parts", "navigation", "drone", "teleoperation", "finale"]);

export function focusOf(mission: Mission, owners: ChapterId[]): { lit: number; dim: number; accent: THREE.Color } {
  let strongest = 0;
  let accent = accentOf(owners[0] ?? "team");
  for (const id of owners) {
    const presence = presenceOf(mission.timeline, id);
    if (presence > strongest) [strongest, accent] = [presence, accentOf(id)];
  }
  const elsewhere = CHAPTERS.reduce(
    (sum, { id }) => (UNFOCUSED.has(id) || owners.includes(id) ? sum : sum + presenceOf(mission.timeline, id)),
    0,
  );
  return { lit: strongest, dim: Math.min(1, elsewhere), accent };
}

const mixed = new THREE.Color();

export function lightPart(
  { fill, line }: CadMaterials,
  accent: THREE.Color,
  lit: number,
  dim: number,
  cameraDistance: number,
): void {
  line.uniforms.uLine.value.copy(BONE).lerp(accent, lit);
  line.uniforms.uLineOpacity.value = THREE.MathUtils.lerp(0.42 * (1 - 0.78 * dim), 0.85, lit);
  line.uniforms.uDepthFade.value.set(cameraDistance + 0.4, cameraDistance + 3);
  fill.uniforms.uFill.value.copy(FILL).multiplyScalar(1 - 0.55 * dim);
  fill.uniforms.uFill.value.lerp(mixed.copy(accent).multiplyScalar(0.16), lit * 0.6);
  fill.uniforms.uRim.value
    .copy(RIM)
    .multiplyScalar(1 - 0.6 * dim)
    .lerp(accent, lit);
}

export function scanIn(materials: CadMaterials, bottom: number, top: number, amount: number): void {
  materials.clipBelow.value = -1e3;
  materials.clipAbove.value = amount >= 1 ? 1e3 : THREE.MathUtils.lerp(bottom - 0.1, top + 0.1, amount);
}

export const EXPLODED_LIFT = 0.16;
// Heights the arm and the payload trade places between, so one line sweeps through both.
export const SWAP_BOTTOM = 0.2;
export const SWAP_TOP = 1.05;

// Moves along the same line as scanIn, so a part leaves just as its replacement arrives.
export function scanOut(materials: CadMaterials, bottom: number, top: number, amount: number): void {
  materials.clipAbove.value = 1e3;
  materials.clipBelow.value = amount >= 1 ? 1e3 : THREE.MathUtils.lerp(bottom - 0.1, top + 0.1, amount);
}
