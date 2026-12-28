import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { accentOf, lightPart, scanIn, toWorld, useMission } from "../mission";
import { BASE_ANTENNA_HEIGHT, BASE_STATION } from "../missionWorld";
import { aimBeam, createBaseStation, createBeam } from "../props";
import { presenceOf } from "../shots";
import { settle } from "./ground";

export function RadioLink() {
  const mission = useMission();
  const { station, uplink, downlink, antenna, base } = useMemo(() => {
    const base = settle(BASE_STATION.clone());
    const station = createBaseStation(BASE_ANTENNA_HEIGHT);
    station.object.position.copy(base);
    const accent = accentOf("communications");
    return {
      station,
      base: base.clone().setY(base.y + BASE_ANTENNA_HEIGHT),
      antenna: new THREE.Vector3(),
      uplink: createBeam(accent, 0.011, 1.3),
      downlink: createBeam(new THREE.Color("#ffffff"), 0.007, 1.3),
    };
  }, []);

  useFrame(() => {
    const presence = presenceOf(mission.timeline, "communications");
    station.object.visible = uplink.mesh.visible = downlink.mesh.visible = presence > 0.01;
    if (!station.object.visible) return;
    antenna.copy(toWorld(mission, -0.3, 1.5, -0.05));
    aimBeam(uplink, antenna, base);
    aimBeam(downlink, base.clone().setY(base.y - 0.14), antenna.clone().setY(antenna.y - 0.14));
    for (const { material } of [uplink, downlink]) {
      material.uniforms.uOpacity.value = presence;
      material.uniforms.uShift.value = mission.seconds * 1.6;
    }
    lightPart(station.materials, accentOf("communications"), presence, 0, 14);
    scanIn(station.materials, base.y - BASE_ANTENNA_HEIGHT, base.y + 0.35, presence);
  }, -1);

  return (
    <>
      <primitive object={station.object} />
      <primitive object={uplink.mesh} />
      <primitive object={downlink.mesh} />
    </>
  );
}
