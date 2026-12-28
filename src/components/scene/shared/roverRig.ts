import * as THREE from "three";

const WHEEL_RADIUS = 0.119;

interface Wheel {
  node: THREE.Object3D;
  rest: THREE.Vector3;
}

interface SuspensionSide {
  rocker: THREE.Object3D;
  pivot: THREE.Vector3;
  wheels: Wheel[];
}

interface RoverRig {
  body: THREE.Object3D;
  bodyRest: THREE.Vector3;
  left: SuspensionSide;
  right: SuspensionSide;
}

type GroundSampler = (x: number, z: number) => number;

export function requirePart(scene: THREE.Object3D, name: string): THREE.Object3D {
  const node = scene.getObjectByName(name);
  if (!node) throw new Error(`The model is missing its ${name} part, rerun "bun run models"`);
  return node;
}

function findSide(scene: THREE.Object3D, side: "left" | "right"): SuspensionSide {
  const rocker = requirePart(scene, `side_${side}`);
  const wheels = ["front", "center", "back"].map((axle) => {
    const node = requirePart(scene, `wheel_${side}_${axle}`);
    return { node, rest: node.position.clone() };
  });
  return { rocker, pivot: rocker.position.clone(), wheels };
}

export function createRoverRig(scene: THREE.Object3D): RoverRig {
  const body = requirePart(scene, "body");
  return { body, bodyRest: body.position.clone(), left: findSide(scene, "left"), right: findSide(scene, "right") };
}

// Stands the rover on the ground. groundAt takes rover-local x and z, so the caller owns position and heading.
export function poseRover(rig: RoverRig, root: THREE.Object3D, groundAt: GroundSampler, distance: number): void {
  const poseOf = ({ pivot, wheels }: SuspensionSide): { height: number; pitch: number } => {
    const [front, , back] = wheels;
    const frontHeight = groundAt(front.rest.x, front.rest.z);
    const backHeight = groundAt(back.rest.x, back.rest.z);
    const slope = (frontHeight - backHeight) / (front.rest.x - back.rest.x);
    return { height: backHeight + slope * (pivot.x - back.rest.x), pitch: Math.atan(slope) };
  };

  const { body, bodyRest, left, right } = rig;
  const leftPose = poseOf(left);
  const rightPose = poseOf(right);
  const height = (leftPose.height + rightPose.height) / 2;
  const rollSlope = (leftPose.height - rightPose.height) / (left.pivot.z - right.pivot.z);
  root.position.y = height;
  root.rotation.x = -Math.atan(rollSlope);

  // The differential bar holds the chassis at the average pitch of the two rockers.
  const bodyPitch = (leftPose.pitch + rightPose.pitch) / 2;
  const cos = Math.cos(bodyPitch);
  const sin = Math.sin(bodyPitch);
  const dx = bodyRest.x - left.pivot.x;
  const dy = bodyRest.y - left.pivot.y;
  body.rotation.z = bodyPitch;
  body.position.set(left.pivot.x + dx * cos - dy * sin, left.pivot.y + dx * sin + dy * cos, bodyRest.z);

  for (const [side, pose] of [
    [left, leftPose],
    [right, rightPose],
  ] as const) {
    side.rocker.position.copy(side.pivot);
    side.rocker.rotation.z = pose.pitch;
    for (const { node, rest } of side.wheels) {
      const x =
        side.pivot.x + (rest.x - side.pivot.x) * Math.cos(pose.pitch) - (rest.y - side.pivot.y) * Math.sin(pose.pitch);
      const contact = groundAt(x, rest.z);
      node.position.set(x, contact - height - rest.z * rollSlope + WHEEL_RADIUS, rest.z);
      node.rotation.z = -distance / WHEEL_RADIUS;
    }
  }
}
