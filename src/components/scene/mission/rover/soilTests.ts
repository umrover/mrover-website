import * as THREE from "three";
import { createCadMaterials, type CadMaterials } from "@/components/scene/shared/cadModel";
import { NEUTRAL_LOOK } from "../mission";

const { smoothstep } = THREE.MathUtils;

// All sizes are in the payload model's own units, where 1 is 24.5 cm.
const FLOOR = -0.085;
const VIAL_HEIGHT = 0.2;
const VIAL_RADIUS = 0.034;
// The payload's own funnel turns about the drill, so every vial is this far from it.
const RING = 0.235;
const FUNNEL_AXIS = -0.0595;
// Lines sample A's pair up with the compartment in front of the drill.
const RING_START = (2.0071 + 1.1693) / 2;
const LIQUID_HEIGHT = 0.12;
const DROP_FROM = 0.17;
const GRAINS = 7;

const SOIL = new THREE.Color("#5a2d1a");
const GRIESS = { clarity: 0.65, reagent: new THREE.Color("#e4ddd0"), positive: new THREE.Color("#e8368f") };
const BCA = { clarity: 0.1, reagent: new THREE.Color("#7fbf6a"), positive: new THREE.Color("#6b35a8") };

type Span = [from: number, to: number];

// Stops are angles in radians from funnelGeometry.ts in the base station GUI.
const VIALS = [
  { stop: 2.0071, test: BCA, isPositive: true, pour: [0.3, 0.42] as Span },
  { stop: 1.1693, test: GRIESS, isPositive: true, pour: [0.42, 0.54] as Span },
  { stop: 5.1662, test: BCA, isPositive: false, pour: [0.56, 0.68] as Span },
  { stop: 4.3284, test: GRIESS, isPositive: false, pour: [0.68, 0.8] as Span },
];

const around = (stop: number, y: number): THREE.Vector3 =>
  new THREE.Vector3(Math.cos(stop - RING_START) * RING, y, FUNNEL_AXIS + Math.sin(stop - RING_START) * RING);

const REACTION_TIME = 0.32;

interface SoilTests {
  object: THREE.Group;
  materials: CadMaterials;
  bcaTop: THREE.Vector3;
  griessTop: THREE.Vector3;
  update: (progress: number, shown: number) => void;
}

// Griess turns pink with nitrite and BCA turns purple with protein. The vials stand in for hardware that has no CAD yet.
export function createSoilTests(): SoilTests {
  const object = new THREE.Group();
  const materials = createCadMaterials(NEUTRAL_LOOK);
  const tube = new THREE.CylinderGeometry(VIAL_RADIUS, VIAL_RADIUS, VIAL_HEIGHT, 32, 1, true);
  const rims = new THREE.EdgesGeometry(tube, 30);
  const glass = new THREE.MeshBasicMaterial({ color: "#dfeeff", transparent: true, depthWrite: false });
  const filling = new THREE.CylinderGeometry(VIAL_RADIUS * 0.86, VIAL_RADIUS * 0.86, 1, 20).translate(0, 0.5, 0);
  const soilMaterial = new THREE.MeshBasicMaterial({ color: SOIL });
  const vials = VIALS.map((spec) => {
    const wall = new THREE.Group();
    wall.add(new THREE.LineSegments(rims, materials.line), new THREE.Mesh(tube, glass));
    wall.position.copy(around(spec.stop, FLOOR + VIAL_HEIGHT / 2));
    const soil = new THREE.Mesh(filling, soilMaterial);
    soil.position.copy(around(spec.stop, FLOOR));
    const liquid = new THREE.Mesh(filling, new THREE.MeshBasicMaterial({ transparent: true }));
    liquid.position.copy(soil.position);
    object.add(wall, soil, liquid);
    return { ...spec, soil, liquid };
  });

  const grainMaterial = new THREE.MeshBasicMaterial({ color: "#d99a68" });
  const grain = new THREE.IcosahedronGeometry(0.009);
  const grains = Array.from({ length: GRAINS }, () => new THREE.Mesh(grain, grainMaterial));
  object.add(...grains);

  const update: SoilTests["update"] = (progress, shown) => {
    object.visible = shown > 0.01;
    if (!object.visible) return;
    glass.opacity = 0.16 * shown;
    const filled = smoothstep(shown, 0.6, 1);

    for (const { soil, liquid, pour, test, isPositive } of vials) {
      soil.visible = liquid.visible = filled > 0;
      const settled = smoothstep(progress, ...pour);
      const reaction = isPositive ? smoothstep(progress, pour[0] + 0.06, pour[0] + 0.06 + REACTION_TIME) : 0;
      soil.scale.y = 0.001 + 0.028 * settled * filled;
      liquid.position.y = FLOOR + soil.scale.y;
      liquid.scale.y = 0.001 + LIQUID_HEIGHT * filled;
      liquid.material.opacity = 1 - test.clarity * (1 - reaction);
      liquid.material.color.copy(test.reagent).lerp(test.positive, reaction);
    }

    const pouring = vials.find(({ pour: [from, to] }) => progress > from && progress < to);
    grains.forEach((mesh, i) => {
      const elapsed = pouring ? (progress - pouring.pour[0]) / (pouring.pour[1] - pouring.pour[0]) : 0;
      const drop = elapsed * 1.7 - (i / GRAINS) * 0.7;
      mesh.visible = pouring !== undefined && filled > 0.5 && drop > 0 && drop < 1;
      if (!pouring || !mesh.visible) return;
      mesh.position.copy(pouring.soil.position);
      mesh.position.x += Math.sin(i * 2.4) * 0.013;
      mesh.position.y = THREE.MathUtils.lerp(DROP_FROM, FLOOR + LIQUID_HEIGHT, drop * drop);
      mesh.position.z += Math.cos(i * 2.4) * 0.013;
    });
  };

  const [bcaTop, griessTop] = VIALS.map(({ stop }) => around(stop, FLOOR + VIAL_HEIGHT));
  return { object, materials, bcaTop, griessTop, update };
}
