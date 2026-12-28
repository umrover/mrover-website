import * as THREE from "three";
import { GOAL, LOOKOUT } from "./missionWorld";

export type ChapterId =
  | "team"
  | "parts"
  | "mobility"
  | "chassis"
  | "robotic-arm"
  | "science-payload"
  | "astrobiology"
  | "power"
  | "embedded-hardware"
  | "communications"
  | "localization"
  | "perception"
  | "navigation"
  | "drone"
  | "teleoperation"
  | "embedded-software"
  | "finale";

interface Shot {
  focus: [x: number, y: number, z: number];
  inWorld?: boolean;
  size: number;
  // Degrees. 0 looks at the rover's nose, 90 at its right side, -90 at its left side towards the sun.
  azimuth: number;
  elevation: number;
  fov?: number;
  region?: "side" | "full" | "panel";
}

export interface Chapter {
  id: ChapterId;
  shot: Shot;
  // Metres along the route. Each chapter has to start where the last one ended.
  drive: [from: number, to: number];
}

const SHOWCASE = 4.5;

const chapter = (id: ChapterId, shot: Shot, from: number, to = from): Chapter => ({ id, shot, drive: [from, to] });

export const CHAPTERS: Chapter[] = [
  chapter("team", { focus: [0.05, 0.78, 0], size: 0.98, azimuth: -50, elevation: 6 }, 1, 2),
  chapter("parts", { focus: [0.12, 1.05, 0], size: 1.38, azimuth: -38, elevation: 13, region: "full" }, 2),
  chapter("mobility", { focus: [0, 0.27, -0.3], size: 0.68, azimuth: -90, elevation: 5 }, 2, SHOWCASE),
  chapter("chassis", { focus: [-0.08, 0.86, 0], size: 0.8, azimuth: -128, elevation: 20 }, SHOWCASE),
  chapter("robotic-arm", { focus: [0.5, 0.74, 0], size: 0.52, azimuth: -52, elevation: 9 }, SHOWCASE),
  chapter("science-payload", { focus: [0.32, 0.34, 0], size: 0.42, azimuth: -32, elevation: 8 }, SHOWCASE),
  chapter("astrobiology", { focus: [0.36, 0.545, -0.03], size: 0.13, azimuth: -67, elevation: 12 }, SHOWCASE),
  chapter("power", { focus: [0, 0.34, 0], size: 0.72, azimuth: -76, elevation: 48 }, SHOWCASE),
  chapter("embedded-hardware", { focus: [0.02, 0.68, 0], size: 0.115, azimuth: -92, elevation: 46 }, SHOWCASE),
  chapter("communications", { focus: [-0.9, 1.15, 0.5], size: 1.65, azimuth: -56, elevation: 5 }, SHOWCASE, LOOKOUT),
  chapter("localization", { focus: [0.35, 0.42, 0], size: 1.25, azimuth: -34, elevation: 30 }, LOOKOUT),
  chapter(
    "perception",
    { focus: [7.75, 0.3, -0.05], inWorld: true, size: 1.05, azimuth: 10, elevation: 15, fov: 52 },
    LOOKOUT,
  ),
  chapter(
    "navigation",
    { focus: [14.4, 0, 0.8], inWorld: true, size: 7.2, azimuth: -82, elevation: 46 },
    LOOKOUT,
    GOAL,
  ),
  chapter("drone", { focus: [24.9, 0.95, -0.6], inWorld: true, size: 2.35, azimuth: -54, elevation: 13 }, GOAL),
  chapter(
    "teleoperation",
    { focus: [0.05, 0.72, 0], size: 1, azimuth: -46, elevation: 16, region: "panel" },
    GOAL,
    GOAL + 2.5,
  ),
  chapter(
    "embedded-software",
    { focus: [0.24, 0.3, -0.3], size: 0.46, azimuth: -70, elevation: 24 },
    GOAL + 2.5,
    GOAL + 3.6,
  ),
  chapter("finale", { focus: [0.12, 1.05, 0], size: 1.42, azimuth: -52, elevation: 9 }, GOAL + 3.6),
];

export interface Timeline {
  position: number;
}

// Where the middle of the screen is when a title lands, and when it lets go again.
export interface Stop {
  from: number;
  to: number;
}

// How far the scene and the camera still move while a title is held.
const HOLD_DRIFT = 0.03;
const HOLD_TURN = 4;

interface Knot {
  at: number;
  position: number;
  turn: number;
}

export function scrollKnots(stops: Stop[]): Knot[] {
  return stops.flatMap(({ from, to }, index): Knot[] => {
    if (to <= from) return [{ at: from, position: index, turn: 0 }];
    // Turns towards the next shot, so the camera never doubles back when the title lets go.
    const next = CHAPTERS[Math.min(index + 1, CHAPTERS.length - 1)].shot.azimuth;
    const turn = HOLD_TURN * (next < CHAPTERS[index].shot.azimuth ? -1 : 1);
    return [
      { at: from, position: index, turn: -turn },
      { at: to, position: index + HOLD_DRIFT, turn },
    ];
  });
}

export function readKnots(middle: number, knots: Knot[]): Omit<Knot, "at"> {
  const next = knots.findIndex(({ at }) => at > middle);
  if (next === 0) return knots[0];
  if (next < 0) return knots[knots.length - 1];
  const [a, b, c, d] = around(knots, next - 1);
  const span = c.at - b.at;
  const t = (middle - b.at) / span;
  const read = (value: (knot: Knot) => number): number => {
    const slope = (from: Knot, to: Knot): number =>
      to.at > from.at ? (value(to) - value(from)) / (to.at - from.at) : 0;
    return hermite(
      value(b),
      value(c),
      gentler(slope(a, b), slope(b, c)) * span,
      gentler(slope(b, c), slope(c, d)) * span,
      t,
    );
  };
  return { position: read(({ position }) => position), turn: read(({ turn }) => turn) };
}

// In chapters. The scene runs ahead of the text so each animation finishes as its title is centered.
const LEAD = 0.2;
const PLAY_FROM = -0.45;

// The lead fades out at both ends, so the page opens on the first shot and stops on the last.
export function sceneTimeline(position: number): Timeline {
  return {
    position: position + LEAD * THREE.MathUtils.clamp(Math.min(position, CHAPTERS.length - 1 - position), 0, 1),
  };
}

// Slows the camera near each shot without stopping it, so the shot still holds when its title is centered.
export function cameraTimeline({ position }: Timeline): Timeline {
  return { position: position - (0.6 * Math.sin(position * Math.PI * 2)) / (Math.PI * 2) };
}

const indexOf = new Map(CHAPTERS.map(({ id }, index) => [id, index]));
const offsetOf = ({ position }: Timeline, id: ChapterId): number => position - (indexOf.get(id) ?? 0);

export const isBefore = (timeline: Timeline, id: ChapterId): boolean => offsetOf(timeline, id) < 0;

// Neighbouring chapters always add up to 1.
export function presenceOf(timeline: Timeline, id: ChapterId): number {
  return 1 - THREE.MathUtils.smootherstep(Math.abs(offsetOf(timeline, id)), 0.28, 0.72);
}

export const explodedAt = (timeline: Timeline): number =>
  presenceOf(timeline, "parts") + presenceOf(timeline, "finale");

export function progressOf(timeline: Timeline, id: ChapterId): number {
  return THREE.MathUtils.clamp((offsetOf(timeline, id) - PLAY_FROM) / (LEAD - PLAY_FROM), 0, 1);
}

// Harmonic mean of two slopes, or 0 where the direction changes. Curves built with it never overshoot.
const gentler = (before: number, after: number): number =>
  before * after <= 0 ? 0 : (2 * before * after) / (before + after);

function hermite(from: number, to: number, start: number, end: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * start + (3 * t2 - 2 * t3) * to + (t3 - t2) * end;
}

const glide = (a: number, b: number, c: number, d: number, t: number): number =>
  hermite(b, c, gentler(b - a, c - b), gentler(c - b, d - c), t);

function catmullRom(t: number, [a, b, c, d]: number[]): number {
  const start = (c - a) / 2;
  const end = (d - b) / 2;
  return b + t * (start + t * (3 * (c - b) - 2 * start - end + t * (2 * (b - c) + start + end)));
}

const around = <Value>(values: Value[], index: number): [Value, Value, Value, Value] => {
  const at = (i: number): Value => values[THREE.MathUtils.clamp(i, 0, values.length - 1)];
  return [at(index - 1), at(index), at(index + 1), at(index + 2)];
};

export function distanceOf({ position }: Timeline): number {
  const index = THREE.MathUtils.clamp(Math.round(position), 0, CHAPTERS.length - 1);
  const [from, to] = CHAPTERS[index].drive;
  return THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(position - index, -0.5, LEAD));
}

const DELIVERY = { length: 6.6, speed: 0.4 };

export function deliver(driven: number, { position }: Timeline, delta: number): number {
  const offset = offsetOf({ position }, "teleoperation");
  const isOpen = Math.abs(offset) < 0.35;
  const speed = DELIVERY.speed * THREE.MathUtils.clamp((DELIVERY.length - driven) / 0.6, 0, 1);
  // Scrolling back up takes it back to where the drone left it.
  const limit = DELIVERY.length * THREE.MathUtils.smoothstep(offset, -0.65, -0.3);
  return Math.min(driven + (isOpen ? speed * delta : 0), limit);
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Framing {
  focus: THREE.Vector3;
  size: number;
  azimuth: number;
  elevation: number;
  fov: number;
  region: Region;
}

// Shots blend as orbits, not as positions, so the camera swings around the rover and never cuts through it.
export function frameTimeline(
  { position }: Timeline,
  toWorld: (shot: Shot) => THREE.Vector3,
  regionFor: (chapter: Chapter) => Region,
): Framing {
  const index = Math.min(Math.floor(position), CHAPTERS.length - 1);
  const t = Math.min(position - index, 1);
  const shots = around(CHAPTERS, index).map((chapter) => ({
    ...chapter.shot,
    world: toWorld(chapter.shot),
    area: regionFor(chapter),
  }));
  const mix = (read: (shot: (typeof shots)[number]) => number): number => {
    const [a, b, c, d] = shots.map(read);
    return glide(a, b, c, d, t);
  };
  return {
    focus: new THREE.Vector3(
      mix(({ world }) => world.x),
      mix(({ world }) => world.y),
      mix(({ world }) => world.z),
    ),
    size: Math.exp(mix(({ size }) => Math.log(size))),
    // Catmull-Rom keeps turning through a chapter where the orbit changes direction. glide would stop there.
    azimuth: THREE.MathUtils.degToRad(
      catmullRom(
        t,
        shots.map(({ azimuth }) => azimuth),
      ),
    ),
    elevation: THREE.MathUtils.degToRad(mix(({ elevation }) => elevation)),
    fov: mix(({ fov }) => fov ?? 30),
    region: {
      x: mix(({ area }) => area.x),
      y: mix(({ area }) => area.y),
      width: mix(({ area }) => area.width),
      height: mix(({ area }) => area.height),
    },
  };
}

export function shotDistance({ size, fov, region }: Framing, aspect: number): number {
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  return size / (halfHeight * Math.min(region.height, region.width * aspect));
}
