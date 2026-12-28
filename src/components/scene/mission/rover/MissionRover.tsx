import { Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { addPaintedTwin } from "@/components/scene/basestation/roverPaint";
import { useCadScene, type CadMaterials } from "@/components/scene/shared/cadModel";
import { ErrorBoundary } from "@/components/scene/shared/ErrorBoundary";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import { createRoverRig, poseRover, requirePart } from "@/components/scene/shared/roverRig";
import {
  dress,
  EXPLODED_LIFT,
  focusOf,
  lightPart,
  scanIn,
  scanOut,
  SWAP_BOTTOM,
  SWAP_TOP,
  useMission,
  type MarkId,
  type Mission,
} from "../mission";
import type { Point } from "../props";
import { explodedAt, isBefore, presenceOf, progressOf, type ChapterId } from "../shots";
import { Warmup } from "../Warmup";
import { CommandPacket } from "./CommandPacket";
import { PowerPack } from "./PowerPack";
import { ScienceBoard } from "./ScienceBoard";
import { SciencePayload } from "./SciencePayload";

interface PartSpec {
  name: string;
  owners: ChapterId[];
  exploded: Point;
}

const ARM_JOINTS = ["arm_a", "arm_b", "arm_c", "arm_d", "arm_e", "gripper"];

const PARTS: PartSpec[] = [
  { name: "chassis", owners: ["chassis"], exploded: [0, 0, 0] },
  { name: "lid", owners: ["chassis"], exploded: [-0.02, 0.5, 0] },
  { name: "mast", owners: ["chassis"], exploded: [-0.28, 0.28, 0] },
  { name: "camera", owners: ["chassis"], exploded: [-0.28, 0.28, 0] },
  { name: "gps_left", owners: ["localization"], exploded: [-0.12, 0.3, -0.42] },
  { name: "gps_right", owners: ["localization"], exploded: [-0.12, 0.3, 0.42] },
  { name: "antenna", owners: ["communications"], exploded: [-0.5, 0.42, 0] },
  { name: "zed", owners: ["perception"], exploded: [0.34, -0.04, 0] },
  ...ARM_JOINTS.map((name): PartSpec => ({
    name,
    owners: ["robotic-arm"],
    exploded: name === "arm_a" ? [0.42, 0.42, 0] : [0, 0, 0],
  })),
  { name: "side_left", owners: ["mobility"], exploded: [0, 0, -0.26] },
  { name: "side_right", owners: ["mobility"], exploded: [0, 0, 0.26] },
  ...["left", "right"].flatMap((side) =>
    ["front", "center", "back"].map((axle): PartSpec => ({
      name: `wheel_${side}_${axle}`,
      owners: side === "left" && axle === "front" ? ["mobility", "embedded-software"] : ["mobility"],
      exploded: [0, 0, side === "left" ? -0.5 : 0.5],
    })),
  ),
];

const ARM_AWAY: ChapterId[] = ["science-payload", "astrobiology", "power", "embedded-hardware"];
const LID_OFF: ChapterId[] = ["power", "embedded-hardware"];

const total = (mission: Mission, ids: ChapterId[]): number =>
  Math.min(
    1,
    ids.reduce((sum, id) => sum + presenceOf(mission.timeline, id), 0),
  );

interface RigPart extends PartSpec {
  node: THREE.Object3D;
  rest: THREE.Vector3;
  center: THREE.Vector3;
  materials: CadMaterials;
  isPosed: boolean;
}

export function MissionRover() {
  const mission = useMission();
  const scene = useCadScene("rover");
  const heading = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);

  const rig = useMemo(() => {
    scene.updateMatrixWorld(true);
    const parts = PARTS.map((spec): RigPart => {
      const node = requirePart(scene, spec.name);
      // Nested joints follow the first child, so only the part's own mesh gets its material.
      const own = node.children[0];
      addPaintedTwin(spec.name, own);
      const center = new THREE.Box3().setFromObject(own).getCenter(new THREE.Vector3());
      return {
        ...spec,
        node,
        rest: node.position.clone(),
        center: node.worldToLocal(center),
        materials: dress(own),
        isPosed: /^(side|wheel)_/.test(spec.name),
      };
    });
    return { suspension: createRoverRig(scene), parts, byName: new Map(parts.map((part) => [part.name, part])) };
  }, [scene]);

  useFrame(() => {
    if (!heading.current || !root.current) return;
    const { timeline, pose, cameraDistance, marks } = mission;
    const here = (id: ChapterId): number => presenceOf(timeline, id);
    const played = (id: ChapterId): number => progressOf(timeline, id);

    const cos = Math.cos(pose.yaw);
    const sin = Math.sin(pose.yaw);
    heading.current.position.set(pose.x, 0, pose.z);
    heading.current.rotation.y = pose.yaw;
    poseRover(
      rig.suspension,
      root.current,
      (x, z) => groundHeight(pose.x + x * cos + z * sin, pose.z - x * sin + z * cos),
      mission.distance,
    );
    mission.tilt.copy(root.current.quaternion);
    mission.height = root.current.position.y;

    const explode = explodedAt(timeline);
    const armShown = 1 - total(mission, ARM_AWAY);
    const lidShown = 1 - total(mission, LID_OFF);
    root.current.position.y += explode * EXPLODED_LIFT;

    for (const { name, node, rest, exploded, owners, materials, isPosed } of rig.parts) {
      const { lit, dim, accent } = focusOf(mission, owners);
      lightPart(materials, accent, lit, dim, cameraDistance);
      if (!isPosed) node.position.copy(rest);
      node.position.x += exploded[0] * explode;
      node.position.y += exploded[1] * explode;
      node.position.z += exploded[2] * explode;
      if (ARM_JOINTS.includes(name)) {
        const [bottom, top] = [mission.height + SWAP_BOTTOM, mission.height + SWAP_TOP];
        if (isBefore(timeline, "science-payload")) scanOut(materials, bottom, top, 1 - armShown);
        else scanIn(materials, bottom, top, armShown);
      }
      if (name === "lid") scanIn(materials, mission.height + 0.47, mission.height + 0.68, lidShown);
    }

    const reach = here("robotic-arm") * Math.sin(played("robotic-arm") * Math.PI);
    const joint = (name: string): THREE.Object3D => rig.byName.get(name)?.node ?? scene;
    joint("arm_a").position.z += here("robotic-arm") * Math.sin(played("robotic-arm") * Math.PI * 2) * 0.1;
    joint("arm_b").rotation.z = -0.62 * reach;
    joint("arm_c").rotation.z = 0.42 * reach;
    joint("arm_d").rotation.z = 0.5 * reach;
    joint("gripper").position.z += 0.02 * reach;

    const pinPart = (id: MarkId, name: string): void => {
      const part = rig.byName.get(name);
      if (!part) return;
      marks[id].opacity = THREE.MathUtils.smoothstep(explode, 0.7, 1);
      part.node.localToWorld(marks[id].point.copy(part.center));
    };
    heading.current.updateMatrixWorld(true);
    pinPart("part:mobility", "wheel_left_center");
    pinPart("part:chassis", "lid");
    pinPart("part:robotic-arm", "arm_c");
    pinPart("part:communications", "antenna");
    pinPart("part:localization", "gps_left");
    pinPart("part:perception", "zed");

    const { body } = rig.suspension;
    body.localToWorld(marks["gps-left"].point.set(-0.242, 0.955, -0.408));
    body.localToWorld(marks["gps-right"].point.set(-0.265, 0.955, 0.408));
  }, -1.5);

  return (
    <group ref={heading}>
      <group ref={root}>
        <primitive object={scene} />
        {[SciencePayload, ScienceBoard].map((Cargo) => (
          <ErrorBoundary key={Cargo.name}>
            <Suspense fallback={null}>
              <Cargo />
              <Warmup />
            </Suspense>
          </ErrorBoundary>
        ))}
        <PowerPack />
        <CommandPacket />
      </group>
    </group>
  );
}
