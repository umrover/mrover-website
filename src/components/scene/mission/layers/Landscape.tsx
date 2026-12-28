import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createSkyMaterial, createTerrainGeometry, createTerrainMaterial } from "@/components/scene/shared/marsTerrain";
import { useMission } from "../mission";
import { ROUTE_END, routeSamples } from "../missionWorld";
import { createRibbonMaterial, drapeRibbon } from "./ground";

const TRACK_OFFSET = 0.45;
const FRONT_AXLE = 0.445;

export function Landscape({ focus }: { focus: THREE.Vector3 }) {
  const mission = useMission();
  const ground = useRef<THREE.Mesh>(null);
  const { sky, terrain, geometry, shadow, trackMaterial, tracks } = useMemo(() => {
    const shadow = { value: new THREE.Vector2() };
    return {
      sky: createSkyMaterial(),
      shadow,
      terrain: createTerrainMaterial({ shadow }),
      geometry: createTerrainGeometry(),
      trackMaterial: createRibbonMaterial({ color: "#0c0503", opacity: 0.5, dash: 0.075, gap: 0.6 }),
      tracks: [-TRACK_OFFSET, TRACK_OFFSET].map((side) =>
        drapeRibbon(routeSamples(0, ROUTE_END, side, FRONT_AXLE), 0.1, 0.006, ROUTE_END),
      ),
    };
  }, []);

  useFrame(() => {
    shadow.value.set(mission.pose.x, mission.pose.z);
    trackMaterial.uniforms.uReveal.value = mission.distance;
    ground.current?.position.set(focus.x, 0, focus.z);
  }, -1);

  return (
    <>
      <mesh material={sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[100, 32, 16]} />
      </mesh>
      <mesh ref={ground} material={terrain} geometry={geometry} frustumCulled={false} />
      {tracks.map((track) => (
        <mesh key={track.uuid} geometry={track} material={trackMaterial} frustumCulled={false} />
      ))}
    </>
  );
}
