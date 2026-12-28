import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCadScene } from "@/components/scene/shared/cadModel";
import { accentOf, dress, lightPart, useMission } from "../mission";
import { explodedAt, presenceOf, progressOf } from "../shots";

const BOARD_REST = new THREE.Vector3(0.06, 0.36, 0);
const BOARD_SCALE = 0.08;

export function ScienceBoard() {
  const mission = useMission();
  const board = useCadScene("science_board");
  const materials = useMemo(() => dress(board), [board]);

  useFrame(() => {
    const { timeline, marks, cameraDistance } = mission;
    const lift = presenceOf(timeline, "embedded-hardware");
    const explode = explodedAt(timeline);
    const size = THREE.MathUtils.smoothstep(explode + lift, 0, 0.6);
    board.visible = size > 0;
    board.scale.setScalar(BOARD_SCALE * Math.max(size, 0.001));
    board.position.copy(BOARD_REST);
    board.position.x += 0.08 * explode - 0.04 * lift;
    board.position.y += 0.24 * explode + 0.32 * lift;
    board.rotation.y = Math.PI + lift * (progressOf(timeline, "embedded-hardware") - 0.5) * 0.6;
    lightPart(materials, accentOf("embedded-hardware"), lift, 0, cameraDistance);
    const mark = marks["part:embedded-hardware"];
    mark.opacity = THREE.MathUtils.smoothstep(explode, 0.7, 1);
    board.updateWorldMatrix(true, false);
    board.localToWorld(mark.point.set(0, 0, 0));
  }, -1.4);

  return <primitive object={board} />;
}
