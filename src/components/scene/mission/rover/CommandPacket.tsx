import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { accentOf, useMission } from "../mission";
import { createFlow, runFlow, wireCurve, type Point } from "../props";
import { presenceOf, progressOf } from "../shots";

const CAN_WIRE: Point[] = [
  [-0.12, 0.4, -0.05],
  [0.08, 0.4, -0.16],
  [0.12, 0.4, -0.33],
  [0.3, 0.25, -0.39],
  [0.445, 0.12, -0.44],
];

const PATH = wireCurve(CAN_WIRE);

export function CommandPacket() {
  const mission = useMission();
  const packet = useRef<THREE.Mesh>(null);
  const wire = useMemo(() => createFlow(CAN_WIRE, accentOf("embedded-software"), 0.004, 0.3), []);

  useFrame(() => {
    if (!packet.current) return;
    const { timeline, seconds, marks } = mission;
    const presence = presenceOf(timeline, "embedded-software");
    const trip = progressOf(timeline, "embedded-software");
    const isOutbound = trip < 0.5;
    const along = isOutbound ? trip * 2 : 2 - trip * 2;
    runFlow(wire, presence * 0.7, seconds * 0.4);
    packet.current.visible = presence > 0.2;
    packet.current.scale.setScalar(THREE.MathUtils.smoothstep(presence, 0.2, 0.7));
    PATH.getPointAt(THREE.MathUtils.smoothstep(along, 0.08, 0.92), packet.current.position);
    packet.current.getWorldPosition(marks.command.point);
    marks.state.point.copy(marks.command.point);
    // Held back until the base station screen, which has a see-through panel, is out of the way.
    const labelled = THREE.MathUtils.smoothstep(presence, 0.6, 1);
    marks.command.opacity = isOutbound ? labelled : 0;
    marks.state.opacity = isOutbound ? 0 : labelled;
  }, -1.4);

  return (
    <>
      <primitive object={wire.mesh} />
      <mesh ref={packet} renderOrder={4} visible={false}>
        <sphereGeometry args={[0.014, 16, 12]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} transparent />
      </mesh>
    </>
  );
}
