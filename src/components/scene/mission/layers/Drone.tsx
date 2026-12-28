import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCadScene } from "@/components/scene/shared/cadModel";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import { accentOf, dress, lightPart, scanIn, toWorld, useMission } from "../mission";
import { DRONE_FIND, SCOUT_PATH } from "../missionWorld";
import { explodedAt, presenceOf, progressOf } from "../shots";
import { createRibbonMaterial, drapePatch, drapeRibbon, patchVertexShader, settle } from "./ground";

const SCOUT_HEIGHT = 2.1;
const FOOTPRINT = { x: 0.6, z: 0.8 };
const SURVEY = { minX: 22, minZ: -4, columns: 28, rows: 30, cell: 0.25 };

// The fraction of its path at which the drone first sees each cell, or 2 for never.
function surveyCells(): Float32Array {
  const { minX, minZ, columns, rows, cell } = SURVEY;
  const seen = new Float32Array(columns * rows).fill(2);
  const samples = SCOUT_PATH.getSpacedPoints(160);
  samples.forEach((point, step) => {
    for (let i = 0; i < seen.length; i++) {
      const x = minX + ((i % columns) + 0.5) * cell;
      const z = minZ + (Math.floor(i / columns) + 0.5) * cell;
      if (Math.abs(x - point.x) > FOOTPRINT.x || Math.abs(z - point.z) > FOOTPRINT.z) continue;
      seen[i] = Math.min(seen[i], step / (samples.length - 1));
    }
  });
  return seen;
}

export function Drone() {
  const mission = useMission();
  const scene = useCadScene("drone");
  const mallet = useCadScene("mallet");
  const root = useRef<THREE.Group>(null);
  const survey = useRef<THREE.Group>(null);
  const { materials, props, corners, viewGeometry, viewMaterial } = useMemo(() => {
    return {
      materials: dress(scene),
      props: [0, 1, 2, 3].flatMap((i) => scene.getObjectByName(`prop_${i}`) ?? []),
      corners: [0, 1, 2, 3].map(() => new THREE.Vector3()),
      viewGeometry: new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(16 * 3), 3),
      ),
      viewMaterial: new THREE.LineBasicMaterial({ color: accentOf("drone"), transparent: true }),
    };
  }, [scene]);

  const { ground, groundMaterial, ring, ringMaterial, find, findMaterials } = useMemo(() => {
    const { minX, minZ, columns, rows, cell } = SURVEY;
    const [width, depth] = [columns * cell, rows * cell];
    const seen = new THREE.DataTexture(surveyCells(), columns, rows, THREE.RedFormat, THREE.FloatType);
    seen.needsUpdate = true;
    const find = mallet.clone();
    find.scale.setScalar(0.26);
    find.position.copy(settle(DRONE_FIND.clone(), 0.07));
    const circle = Array.from({ length: 49 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return new THREE.Vector3(DRONE_FIND.x + Math.cos(angle) * 0.42, 0, DRONE_FIND.z + Math.sin(angle) * 0.42);
    });
    return {
      find,
      findMaterials: dress(find),
      ring: drapeRibbon(circle, 0.05, 0.06),
      ringMaterial: createRibbonMaterial({ color: "#ffffff", opacity: 0.95, dash: 1, gap: 1.1 }),
      ground: drapePatch(minX + width / 2, minZ + depth / 2, width, depth, 0.035),
      groundMaterial: new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uSeen: { value: seen },
          uBounds: { value: new THREE.Vector4(minX, minZ, width, depth) },
          uCells: { value: new THREE.Vector2(columns, rows) },
          uColor: { value: accentOf("drone") },
          uFlown: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader: patchVertexShader,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSeen;
          uniform vec4 uBounds;
          uniform vec2 uCells;
          uniform vec3 uColor;
          uniform float uFlown;
          uniform float uOpacity;
          varying vec3 vWorld;
          void main() {
            vec2 cell = (vWorld.xz - uBounds.xy) / uBounds.zw * uCells;
            float age = uFlown - texture2D(uSeen, (floor(cell) + 0.5) / uCells).r;
            if (age < 0.0) discard;
            vec2 inCell = abs(fract(cell) - 0.5);
            float gap = 1.0 - smoothstep(0.40, 0.46, max(inCell.x, inCell.y));
            float fresh = 1.0 - smoothstep(0.0, 0.18, age);
            gl_FragColor = vec4(uColor, mix(0.16, 0.5, fresh) * gap * uOpacity);
            #include <colorspace_fragment>
          }
        `,
      }),
    };
  }, [mallet]);

  useFrame(() => {
    if (!root.current || !survey.current) return;
    const { timeline, seconds, marks } = mission;
    const presence = presenceOf(timeline, "drone");
    const exploded = explodedAt(timeline);
    const played = progressOf(timeline, "drone");
    root.current.visible = presence + exploded > 0.01;
    survey.current.visible = presence > 0.01;
    marks["part:drone"].opacity = THREE.MathUtils.smoothstep(exploded, 0.7, 1);
    if (!root.current.visible) return;

    const isScouting = presence > exploded;
    const flown = THREE.MathUtils.smoothstep(played, 0.1, 0.82);
    const drone = root.current.position;
    if (isScouting) {
      SCOUT_PATH.getPointAt(flown, drone);
      drone.y = groundHeight(drone.x, drone.z) + SCOUT_HEIGHT;
    } else drone.copy(toWorld(mission, 0.95, 2.0, 0.55));
    drone.y += Math.sin(seconds * 1.7) * 0.025;
    const isMoving = isScouting ? Math.sin(flown * Math.PI) : 0;
    root.current.rotation.set(Math.sin(seconds * 1.1) * 0.03, mission.pose.yaw + 0.4, -0.12 * isMoving);
    props.forEach((prop, i) => (prop.rotation.z = seconds * (i % 3 === 0 ? 34 : -34) + i));
    lightPart(materials, accentOf("drone"), presence, 0, mission.cameraDistance);
    scanIn(materials, drone.y - 0.3, drone.y + 0.3, THREE.MathUtils.smoothstep(presence + exploded, 0, 0.5));
    marks["part:drone"].point.copy(drone);
    if (!survey.current.visible) return;

    const lens = viewGeometry.getAttribute("position");
    corners.forEach((corner, i) => {
      corner.x = drone.x + (i === 0 || i === 3 ? -FOOTPRINT.x : FOOTPRINT.x);
      corner.z = drone.z + (i < 2 ? -FOOTPRINT.z : FOOTPRINT.z);
      corner.y = groundHeight(corner.x, corner.z) + 0.05;
    });
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      lens.setXYZ(i * 4, drone.x, drone.y - 0.1, drone.z);
      lens.setXYZ(i * 4 + 1, corner.x, corner.y, corner.z);
      lens.setXYZ(i * 4 + 2, corner.x, corner.y, corner.z);
      lens.setXYZ(i * 4 + 3, next.x, next.y, next.z);
    });
    lens.needsUpdate = true;
    viewMaterial.opacity = presence * 0.5;
    groundMaterial.uniforms.uFlown.value = flown;
    groundMaterial.uniforms.uOpacity.value = presence;

    const found = THREE.MathUtils.smoothstep(played, 0.78, 0.95);
    lightPart(findMaterials, accentOf("drone"), found, 0, mission.cameraDistance);
    scanIn(findMaterials, find.position.y - 0.1, find.position.y + 0.1, presence);
    ringMaterial.uniforms.uReveal.value = found * 3;
    ringMaterial.uniforms.uOpacity.value = 0.95 * presence;
    if (found > 0) {
      marks.waypoint.point.copy(find.position);
      marks.waypoint.opacity = found * presence;
    }
  }, -1);

  return (
    <>
      <group ref={root}>
        <primitive object={scene} rotation={[-Math.PI / 2, 0, 0]} scale={0.42} />
      </group>
      <group ref={survey}>
        <mesh geometry={ground} material={groundMaterial} renderOrder={1} frustumCulled={false} />
        <mesh geometry={ring} material={ringMaterial} renderOrder={2} frustumCulled={false} />
        <lineSegments geometry={viewGeometry} material={viewMaterial} frustumCulled={false} />
        <primitive object={find} />
      </group>
    </>
  );
}
