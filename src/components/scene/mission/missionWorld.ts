import * as THREE from "three";

interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

export const BASE_STATION = new THREE.Vector3(-1.7, 0, 6.7);
export const BASE_ANTENNA_HEIGHT = 2.6;
export const ROCKS: Obstacle[] = [
  { x: 11.6, z: 0.5, radius: 0.62 },
  { x: 13.6, z: -1.9, radius: 0.7 },
  { x: 14.4, z: 1.9, radius: 0.66 },
  { x: 16.4, z: -0.1, radius: 0.8 },
  { x: 18.9, z: -2.1, radius: 0.6 },
  { x: 18.7, z: 1.9, radius: 0.55 },
];
export const TARGETS = {
  bottle: new THREE.Vector3(8.35, 0, 0.75),
  mallet: new THREE.Vector3(8.75, 0, -0.35),
  tag: new THREE.Vector3(7.75, 0, -1.15),
};
export const WAYPOINT = new THREE.Vector2(21.5, 0.4);
export const DRONE_FIND = new THREE.Vector3(27.2, 0, -1.4);
export const ASTRONAUT = new THREE.Vector2(31.5, 0.7);
export const SCOUT_PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(23.3, 0, 1.5),
  new THREE.Vector3(24.1, 0, -2),
  new THREE.Vector3(25.2, 0, -2.2),
  new THREE.Vector3(25.7, 0, 1.2),
  new THREE.Vector3(26.8, 0, 1.3),
  DRONE_FIND,
]);

const CELL = 0.25;
// Past the Perception stop at x = 6, so the rover still faces its targets there.
const PLAN_START_X = 7;
const INFLATION = 0.95;

export const COSTMAP = { minX: 5, minZ: -5, columns: 76, rows: 40, cell: CELL };

function costAt(x: number, z: number): number {
  const obstacles = [...ROCKS, ...Object.values(TARGETS).map((target) => ({ x: target.x, z: target.z, radius: 0.15 }))];
  return obstacles.reduce((highest, { x: ox, z: oz, radius }) => {
    const clearance = Math.hypot(x - ox, z - oz) - radius;
    return Math.max(highest, 1 - THREE.MathUtils.smoothstep(clearance, 0, INFLATION));
  }, 0);
}

export const COSTS = Float32Array.from({ length: COSTMAP.columns * COSTMAP.rows }, (_, i) =>
  costAt(
    COSTMAP.minX + ((i % COSTMAP.columns) + 0.5) * CELL,
    COSTMAP.minZ + (Math.floor(i / COSTMAP.columns) + 0.5) * CELL,
  ),
);

const NEIGHBOURS = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [dx, dz])).filter(([dx, dz]) => dx || dz);

// ponytail: linear scan for the cheapest open cell, use a heap if the grid grows past a few thousand cells.
function planPath(from: THREE.Vector2, to: THREE.Vector2): THREE.Vector2[] {
  const { columns, rows, minX, minZ } = COSTMAP;
  const cellOf = (p: THREE.Vector2): number =>
    Math.floor((p.y - minZ) / CELL) * columns + Math.floor((p.x - minX) / CELL);
  const start = cellOf(from);
  const goal = cellOf(to);
  const heuristic = (i: number): number =>
    Math.hypot((i % columns) - (goal % columns), Math.floor(i / columns) - Math.floor(goal / columns));
  const travelled = new Map([[start, 0]]);
  const cameFrom = new Map<number, number>();
  const open = new Set([start]);

  while (open.size > 0) {
    let current = start;
    let best = Infinity;
    for (const cell of open) {
      const score = (travelled.get(cell) ?? Infinity) + heuristic(cell);
      if (score < best) [best, current] = [score, cell];
    }
    if (current === goal) break;
    open.delete(current);
    for (const [dx, dz] of NEIGHBOURS) {
      const column = (current % columns) + dx;
      const row = Math.floor(current / columns) + dz;
      if (column < 0 || column >= columns || row < 0 || row >= rows) continue;
      const next = row * columns + column;
      const cost = (travelled.get(current) ?? Infinity) + Math.hypot(dx, dz) * (1 + 30 * COSTS[next]);
      if (cost >= (travelled.get(next) ?? Infinity)) continue;
      travelled.set(next, cost);
      cameFrom.set(next, current);
      open.add(next);
    }
  }

  const path = [to.clone()];
  for (let cell = cameFrom.get(goal); cell !== undefined && cell !== start; cell = cameFrom.get(cell)) {
    path.unshift(
      new THREE.Vector2(minX + ((cell % columns) + 0.5) * CELL, minZ + (Math.floor(cell / columns) + 0.5) * CELL),
    );
  }
  return [from.clone(), ...path];
}

function smoothPath(points: THREE.Vector2[], passes: number): THREE.Vector2[] {
  let smoothed = points;
  for (let pass = 0; pass < passes; pass++) {
    smoothed = smoothed.map((point, i) => {
      const before = smoothed[i - 1];
      const after = smoothed[i + 1];
      return before && after ? point.clone().multiplyScalar(2).add(before).add(after).multiplyScalar(0.25) : point;
    });
  }
  return smoothed;
}

const straight = (from: THREE.Vector2, toX: number): THREE.Vector2[] =>
  Array.from(
    { length: Math.round(Math.abs(toX - from.x) / CELL) },
    (_, i) => new THREE.Vector2(from.x + (i + 1) * CELL, from.y),
  );

const delivery = (toX: number): THREE.Vector2[] =>
  straight(WAYPOINT, toX).map(({ x }) => {
    const past = THREE.MathUtils.smoothstep(x, 22, 26.5);
    const onward = THREE.MathUtils.smoothstep(x, 26.5, 31);
    return new THREE.Vector2(x, WAYPOINT.y - 0.7 * past + (ASTRONAUT.y - WAYPOINT.y + 0.7) * onward);
  });

const START = new THREE.Vector2(-5, 0);
const PLAN_START = new THREE.Vector2(PLAN_START_X, 0);

const route = new THREE.CatmullRomCurve3(
  smoothPath([START, ...straight(START, PLAN_START_X), ...planPath(PLAN_START, WAYPOINT), ...delivery(40)], 14).map(
    (p) => new THREE.Vector3(p.x, 0, p.y),
  ),
);
route.arcLengthDivisions = 1200;
const ROUTE_LENGTH = route.getLength();

export interface RoutePose {
  x: number;
  z: number;
  yaw: number;
}

const ahead = new THREE.Vector3();
const behind = new THREE.Vector3();

// The two axles sit on the route, which is how the body cuts a corner.
export function routePose(distance: number): RoutePose {
  const at = (metres: number, target: THREE.Vector3): THREE.Vector3 =>
    route.getPointAt(THREE.MathUtils.clamp(metres / ROUTE_LENGTH, 0, 1), target);
  at(distance + 0.45, ahead);
  at(distance - 0.45, behind);
  return {
    x: (ahead.x + behind.x) / 2,
    z: (ahead.z + behind.z) / 2,
    yaw: Math.atan2(behind.z - ahead.z, ahead.x - behind.x),
  };
}

export function distanceAtX(x: number): number {
  let low = 0;
  let high = ROUTE_LENGTH;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (routePose(middle).x < x) low = middle;
    else high = middle;
  }
  return low;
}

export const LOOKOUT = distanceAtX(6);
export const GOAL = distanceAtX(WAYPOINT.x);
export const ROUTE_END = GOAL + 12;

export function routeSamples(from: number, to: number, side = 0, forward = 0): THREE.Vector3[] {
  const count = Math.ceil((to - from) / 0.12);
  return Array.from({ length: count + 1 }, (_, i) => {
    const { x, z, yaw } = routePose(from + ((to - from) * i) / count);
    return new THREE.Vector3(
      x + Math.cos(yaw) * forward + Math.sin(yaw) * side,
      0,
      z - Math.sin(yaw) * forward + Math.cos(yaw) * side,
    );
  });
}

// Same outward spiral as gen_spiral_coordinates in the rover's navigation stack, scaled down to fit the valley.
export function searchSpiral(radius: number, spacing: number): THREE.Vector3[] {
  const turns = Math.ceil(radius / spacing);
  const steps = turns * 40;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * turns * Math.PI * 2;
    const reach = (angle * spacing) / (Math.PI * 2);
    return new THREE.Vector3(WAYPOINT.x + Math.cos(angle) * reach, 0, WAYPOINT.y + Math.sin(angle) * reach);
  });
}
