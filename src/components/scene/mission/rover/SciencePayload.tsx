import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { cutAway, useCadScene } from "@/components/scene/shared/cadModel";
import { requirePart } from "@/components/scene/shared/roverRig";
import { accentOf, dress, focusOf, lightPart, scanIn, SWAP_BOTTOM, SWAP_TOP, useMission } from "../mission";
import { createPayloadRails } from "../props";
import { explodedAt, presenceOf, progressOf } from "../shots";
import { createSoilTests } from "./soilTests";

const PAYLOAD_SCALE = 0.245;
const PAYLOAD_REST = new THREE.Vector3(0.36, 0.525, 0);
const PLUNGE = 0.3;
const COMPARTMENT_FRONT = { min: new THREE.Vector3(-1, -0.1, -0.32), max: new THREE.Vector3(0.455, 0.2, -0.13) };
const COMPARTMENT_LABEL = new THREE.Vector3(0.3, 0.2, -0.1);

export function SciencePayload() {
  const mission = useMission();
  const payload = useCadScene("science_payload");
  const { materials, rails, auger, augerRest, cutaway, soilTests } = useMemo(() => {
    const auger = requirePart(payload, "auger");
    const materials = dress(payload);
    return {
      materials,
      auger,
      augerRest: auger.position.y,
      rails: createPayloadRails(),
      cutaway: cutAway(materials, COMPARTMENT_FRONT.min, COMPARTMENT_FRONT.max),
      soilTests: createSoilTests(),
    };
  }, [payload]);

  useFrame(() => {
    const { timeline, marks, height, cameraDistance } = mission;
    const testing = presenceOf(timeline, "astrobiology");
    const explode = explodedAt(timeline);
    const presence = presenceOf(timeline, "science-payload");
    const shown = Math.min(1, presence + testing + explode);
    const played = progressOf(timeline, "science-payload");
    const lowered = THREE.MathUtils.smoothstep(presence, 0.4, 1);
    const drill = THREE.MathUtils.smoothstep(played, 0.25, 0.95) * lowered;
    payload.visible = rails.object.visible = shown > 0.01;
    payload.position.copy(PAYLOAD_REST);
    payload.position.x += 0.62 * explode;
    payload.position.y -= 0.2 * explode;
    rails.object.position.set(0.62 * explode, -0.2 * explode, 0);
    auger.position.y = augerRest - (PLUNGE * drill) / PAYLOAD_SCALE;
    auger.rotation.y = -(played + 0.4 * lowered) * 40;
    const { accent, lit } = focusOf(mission, ["science-payload"]);
    const dim = focusOf(mission, ["science-payload", "astrobiology"]).dim;
    for (const part of [materials, rails.materials]) {
      lightPart(part, accent, lit, dim, cameraDistance);
      scanIn(part, height + SWAP_BOTTOM, height + SWAP_TOP, shown);
    }
    const mark = marks["part:science-payload"];
    mark.opacity = THREE.MathUtils.smoothstep(explode, 0.7, 1);
    payload.updateWorldMatrix(true, false);
    payload.localToWorld(mark.point.set(0, -0.3, -0.06));

    const opened = Math.min(1, testing + explode);
    cutaway.uToModel.value.copy(payload.matrixWorld).invert();
    cutaway.uCutOpen.value = THREE.MathUtils.smoothstep(opened, 0.2, 0.75);
    const vialsShown = THREE.MathUtils.smoothstep(opened, 0.5, 1);
    lightPart(soilTests.materials, accentOf("astrobiology"), testing, 0, cameraDistance);
    const vialTop = payload.localToWorld(marks.bca.point.copy(soilTests.bcaTop)).y;
    scanIn(soilTests.materials, vialTop - 0.05, vialTop, vialsShown);
    soilTests.update(progressOf(timeline, "astrobiology"), vialsShown);
    payload.localToWorld(marks.griess.point.copy(soilTests.griessTop));
    marks.bca.opacity = marks.griess.opacity = THREE.MathUtils.smoothstep(testing, 0.7, 1);
    payload.localToWorld(marks["part:astrobiology"].point.copy(COMPARTMENT_LABEL));
    marks["part:astrobiology"].opacity = mark.opacity;
  }, -1.4);

  return (
    <>
      <primitive object={payload} scale={PAYLOAD_SCALE}>
        <primitive object={soilTests.object} />
      </primitive>
      <primitive object={rails.object} />
    </>
  );
}
