import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { accentOf, EXPLODED_LIFT, lightPart, scanIn, useMission } from "../mission";
import { createBatteryPlaceholder, createFlow, runFlow, type Point } from "../props";
import { explodedAt, presenceOf } from "../shots";

const BATTERY_REST = new THREE.Vector3(-0.15, 0.33, 0);

const POWER_WIRES: Point[][] = [-1, 1].flatMap((side): Point[][] => [
  [
    [-0.15, 0.42, side * 0.05],
    [0.05, 0.39, side * 0.12],
    [0.1, 0.4, side * 0.33],
    [0.45, 0.12, side * 0.44],
  ],
  [
    [-0.15, 0.42, side * 0.05],
    [0.05, 0.39, side * 0.12],
    [0.1, 0.4, side * 0.33],
    [0.03, 0.27, side * 0.4],
    [0.09, 0.12, side * 0.47],
  ],
  [
    [-0.15, 0.42, side * 0.05],
    [-0.12, 0.4, side * 0.3],
    [-0.3, 0.28, side * 0.4],
    [-0.45, 0.12, side * 0.47],
  ],
]);

export function PowerPack() {
  const mission = useMission();
  const { battery, wires } = useMemo(
    () => ({
      battery: createBatteryPlaceholder(),
      wires: POWER_WIRES.map((points) => createFlow(points, accentOf("power"))),
    }),
    [],
  );

  useFrame(() => {
    const { timeline, height, seconds, cameraDistance, marks } = mission;
    const power = presenceOf(timeline, "power");
    const board = presenceOf(timeline, "embedded-hardware");
    const explode = explodedAt(timeline);
    const shown = Math.min(1, power + board + explode);
    const { object, materials } = battery;
    object.visible = shown > 0.01;
    object.position.copy(BATTERY_REST);
    object.position.y += 0.2 * explode;
    const bottom = height + explode * EXPLODED_LIFT + object.position.y;
    scanIn(materials, bottom, bottom + 0.11, shown);
    lightPart(materials, accentOf("power"), power, board, cameraDistance);
    for (const wire of wires) runFlow(wire, power, seconds * 0.35);
    const mark = marks["part:power"];
    mark.opacity = THREE.MathUtils.smoothstep(explode, 0.7, 1);
    object.getWorldPosition(mark.point);
  }, -1.4);

  return (
    <>
      <primitive object={battery.object} />
      {wires.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}
