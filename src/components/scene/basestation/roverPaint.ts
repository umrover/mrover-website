import * as THREE from "three";
import { applyCadMaterials, createCadMaterials, type CadMaterials } from "@/components/scene/shared/cadModel";

// Only the base station GUI's 3D view sees this layer.
export const GUI_LAYER = 1;

const PAINT: [part: RegExp, color: string][] = [
  [/^(chassis|lid)$/, "#c9b04e"],
  [/^wheel_/, "#4f86bd"],
  [/^side_/, "#85888c"],
  [/^antenna$/, "#8b8f96"],
  [/^(camera|zed|arm_[bd]|gripper)$/, "#22395c"],
  [/./, "#1b1d22"],
];

const materials = new Map<string, CadMaterials>();

function paintOf(part: string): CadMaterials {
  const color = PAINT.find(([pattern]) => pattern.test(part))?.[1] ?? "#1b1d22";
  const known = materials.get(color);
  if (known) return known;
  const paint = createCadMaterials({
    fill: color,
    rim: "#000000",
    line: "#0b0d12",
    lineOpacity: 0.45,
    light: new THREE.Vector3(0.3, 0.8, -0.5),
    depthFade: [50, 100],
  });
  materials.set(color, paint);
  return paint;
}

export function addPaintedTwin(part: string, original: THREE.Object3D): void {
  const twin = original.clone();
  applyCadMaterials(twin, paintOf(part));
  twin.traverse((node) => node.layers.set(GUI_LAYER));
  original.parent?.add(twin);
}
