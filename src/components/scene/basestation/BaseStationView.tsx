import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { toWorld, useMission } from "@/components/scene/mission/mission";
import { GUI_LAYER } from "./roverPaint";
import { progressOf } from "@/components/scene/mission/shots";

const ORBIT = { fov: 50, distance: 2.35, elevation: 0.2, height: 0.7 };
const SKY = new THREE.Color("#87ceeb");

interface BaseStationViewProps {
  stage: RefObject<HTMLElement | null>;
  panel: RefObject<HTMLElement | null>;
}

// Draws the frame, then draws the GUI's own 3D view over the part of it that shows through the 3D island.
export function BaseStationView({ stage, panel }: BaseStationViewProps) {
  const mission = useMission();
  const floor = useRef<THREE.Mesh>(null);
  const clearColor = useMemo(() => new THREE.Color(), []);
  const eye = useMemo(() => {
    const camera = new THREE.PerspectiveCamera(ORBIT.fov, 1, 0.05, 220);
    camera.layers.set(GUI_LAYER);
    return camera;
  }, []);

  useFrame(({ gl, scene, camera, size }) => {
    gl.render(scene, camera);
    // Until the lid is upright the screen is off, and a tilted panel has no rectangle to draw in.
    if (!stage.current || !panel.current?.closest("[data-lit]")) return;
    const frame = stage.current.getBoundingClientRect();
    const hole = panel.current.getBoundingClientRect();
    floor.current?.position.set(mission.pose.x, mission.height - 0.02, mission.pose.z);
    floor.current?.updateMatrixWorld();
    const azimuth = -1.1 + (progressOf(mission.timeline, "teleoperation") - 0.5) * 0.5;
    const reach = ORBIT.distance * Math.cos(ORBIT.elevation);
    const target = toWorld(mission, 0.05, ORBIT.height, 0);
    eye.position.set(
      target.x + reach * Math.cos(azimuth),
      target.y + ORBIT.distance * Math.sin(ORBIT.elevation),
      target.z + reach * Math.sin(azimuth),
    );
    eye.lookAt(target);
    eye.aspect = hole.width / hole.height;
    eye.updateProjectionMatrix();
    gl.getClearColor(clearColor);
    const clearAlpha = gl.getClearAlpha();
    const area = [hole.left - frame.left, size.height - (hole.bottom - frame.top), hole.width, hole.height] as const;
    gl.setViewport(...area);
    gl.setScissor(...area);
    gl.setScissorTest(true);
    gl.setClearColor(SKY, 1);
    gl.render(scene, eye);
    gl.setViewport(0, 0, size.width, size.height);
    gl.setClearColor(clearColor, clearAlpha);
    gl.setScissorTest(false);
  }, 1);

  return (
    <mesh
      ref={(mesh) => {
        floor.current = mesh;
        mesh?.layers.set(GUI_LAYER);
      }}
      rotation-x={-Math.PI / 2}
      frustumCulled={false}
    >
      <circleGeometry args={[90, 48]} />
      <meshBasicMaterial color="#b1d5e2" />
    </mesh>
  );
}
