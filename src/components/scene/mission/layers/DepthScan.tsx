import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCadScene } from "@/components/scene/shared/cadModel";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import { accentOf, dress, lightPart, scanIn, useMission } from "../mission";
import { LOOKOUT, ROCKS, routePose, TARGETS } from "../missionWorld";
import { createTagFace, createTagPost } from "../props";
import { presenceOf, progressOf } from "../shots";
import { seededRandom, settle } from "./ground";

const SCAN_RANGE = 7;
const SCAN_HALF_ANGLE = 0.72;
const BOTTLE_SIZE = { radius: 0.045, height: 0.215 };

function createPointCloud(eye: THREE.Vector3, yaw: number): THREE.BufferGeometry {
  const random = seededRandom(23);
  const points: number[] = [];
  const kinds: number[] = [];
  const add = (x: number, y: number, z: number, kind: number): void => {
    points.push(x, y, z);
    kinds.push(kind);
  };
  // Rows of returns fan out from the camera, the way a stereo depth image lands on the ground.
  for (let i = 0; i < 16000; i++) {
    const range = 0.7 + (SCAN_RANGE - 0.7) * Math.round(random() ** 0.8 * 130) * (1 / 130);
    const angle = (Math.round(random() * 170) / 85 - 1) * SCAN_HALF_ANGLE - yaw;
    const x = eye.x + Math.cos(angle) * range;
    const z = eye.z + Math.sin(angle) * range;
    const rock = ROCKS.find((candidate) => Math.hypot(candidate.x - x, candidate.z - z) < candidate.radius);
    const bump = rock ? Math.sqrt(1 - (Math.hypot(rock.x - x, rock.z - z) / rock.radius) ** 2) * rock.radius : 0;
    add(x, groundHeight(x, z) + bump + 0.008, z, 0);
  }
  const { bottle, mallet, tag } = TARGETS;
  for (let i = 0; i < 900; i++) {
    const angle = Math.PI / 2 + random() * Math.PI;
    const y = random() * BOTTLE_SIZE.height;
    const radius = (y > 0.18 ? 0.8 : 1.04) * BOTTLE_SIZE.radius;
    const x = bottle.x + Math.cos(angle) * radius;
    const z = bottle.z + Math.sin(angle) * radius;
    add(x, groundHeight(bottle.x, bottle.z) + y, z, 1);
  }
  for (let i = 0; i < 500; i++) {
    const isHead = i < 220;
    const x = mallet.x + (isHead ? (random() - 0.5) * 0.07 : (random() - 0.5) * 0.025);
    const z = mallet.z + (isHead ? 0.13 + (random() - 0.5) * 0.06 : 0.1 - random() * 0.27);
    add(x, groundHeight(mallet.x, mallet.z) + 0.03 + random() * (isHead ? 0.06 : 0.02), z, 1);
  }
  for (let i = 0; i < 700; i++) {
    add(tag.x - 0.02, groundHeight(tag.x, tag.z) + 0.67 + random() * 0.3, tag.z + (random() - 0.5) * 0.3, 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("aKind", new THREE.Float32BufferAttribute(kinds, 1));
  return geometry;
}

interface Detection {
  id: "bottle" | "mallet" | "tag";
  name: string;
  center: THREE.Vector3;
  size: THREE.Vector3;
}

export function DepthScan() {
  const mission = useMission();
  const bottle = useCadScene("nalgene");
  const mallet = useCadScene("mallet");
  const points = useRef<THREE.Points>(null);
  const group = useRef<THREE.Group>(null);
  const boxes = useRef<(THREE.LineSegments | null)[]>([]);

  const targets = useMemo(() => {
    const post = createTagPost();
    const faces = [createTagFace(), createTagFace()];
    faces.forEach((face, i) => {
      const side = i * 2 - 1;
      face.position.set(side * 0.012, 0.82, 0);
      face.rotation.y = (side * Math.PI) / 2;
      post.object.add(face);
    });
    post.object.position.copy(settle(TARGETS.tag.clone()));
    const props = [
      { materials: dress(bottle), ground: groundHeight(TARGETS.bottle.x, TARGETS.bottle.z), height: 0.22 },
      { materials: dress(mallet), ground: groundHeight(TARGETS.mallet.x, TARGETS.mallet.z), height: 0.11 },
      { materials: post.materials, ground: post.object.position.y, height: 0.97 },
    ];
    return { props, post, faces };
  }, [bottle, mallet]);

  const { eye, cloud, material, boxGeometry, boxMaterial, detections } = useMemo(() => {
    const { x, z, yaw } = routePose(LOOKOUT);
    const eye = new THREE.Vector3(x + 0.22 * Math.cos(yaw), groundHeight(x, z) + 0.45, z - 0.22 * Math.sin(yaw));
    const at = (target: THREE.Vector3, lift: number): THREE.Vector3 => settle(target.clone(), lift);
    const detections: Detection[] = [
      {
        id: "bottle",
        name: "Water bottle",
        center: at(TARGETS.bottle, 0.11),
        size: new THREE.Vector3(0.14, 0.27, 0.14),
      },
      { id: "mallet", name: "Mallet", center: at(TARGETS.mallet, 0.055), size: new THREE.Vector3(0.18, 0.15, 0.38) },
      { id: "tag", name: "ArUco tag", center: at(TARGETS.tag, 0.82), size: new THREE.Vector3(0.1, 0.36, 0.36) },
    ];
    return {
      eye,
      detections,
      cloud: createPointCloud(eye, yaw),
      boxGeometry: new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      boxMaterial: new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true }),
      material: new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uEye: { value: eye },
          uReveal: { value: 0 },
          uOpacity: { value: 0 },
          uScale: { value: 1 },
          uNear: { value: new THREE.Color("#ffdcb8") },
          uFar: { value: new THREE.Color("#3d7fd6") },
        },
        vertexShader: /* glsl */ `
          uniform vec3 uEye;
          uniform float uReveal;
          uniform float uScale;
          attribute float aKind;
          varying float vRange;
          varying float vWave;
          varying float vKind;
          void main() {
            vRange = distance(position, uEye);
            vWave = uReveal - vRange;
            vKind = aKind;
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = clamp((aKind > 0.5 ? 0.007 : 0.013) * uScale / -view.z, 1.0, 7.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uNear;
          uniform vec3 uFar;
          uniform float uOpacity;
          varying float vRange;
          varying float vWave;
          varying float vKind;
          void main() {
            if (vWave < 0.0 || length(gl_PointCoord - 0.5) > 0.5) discard;
            float front = 1.0 - smoothstep(0.0, 0.5, vWave);
            vec3 color = mix(uNear, uFar, smoothstep(0.8, 3.6, vRange));
            color = mix(color, vec3(1.0), max(front, vKind * 0.55));
            gl_FragColor = vec4(color, uOpacity * (0.62 + 0.38 * max(front, vKind)));
            #include <colorspace_fragment>
          }
        `,
      }),
    };
  }, []);

  useFrame(({ size, gl }) => {
    const presence = presenceOf(mission.timeline, "perception");
    const played = progressOf(mission.timeline, "perception");
    const reveal = THREE.MathUtils.lerp(0.4, SCAN_RANGE + 0.6, THREE.MathUtils.smoothstep(played, 0, 0.55));
    if (points.current) points.current.visible = presence > 0.01;
    material.uniforms.uReveal.value = reveal;
    material.uniforms.uOpacity.value = presence;
    material.uniforms.uScale.value = size.height * gl.getPixelRatio();
    const standing = presence + presenceOf(mission.timeline, "navigation");
    // Held back until the title of the chapter before is on its way out.
    const shown = THREE.MathUtils.smoothstep(standing, 0.35, 0.95);
    if (group.current) group.current.visible = shown > 0;
    for (const { materials, ground, height } of targets.props) {
      lightPart(materials, accentOf("perception"), presence, 0, mission.cameraDistance);
      scanIn(materials, ground, ground + height, shown);
    }
    for (const face of targets.faces) face.material.opacity = THREE.MathUtils.smoothstep(shown, 0.85, 1);
    detections.forEach(({ id, name, center, size: boxSize }, i) => {
      const range = center.distanceTo(eye);
      const found = THREE.MathUtils.smoothstep(reveal - range, 0.25, 0.75);
      const box = boxes.current[i];
      if (box) {
        box.visible = found * presence > 0.01;
        box.scale.copy(boxSize).multiplyScalar(1.6 - 0.6 * found);
      }
      const mark = mission.marks[id];
      mark.point.copy(center).setY(center.y + boxSize.y / 2);
      mark.opacity = found * presence;
      mark.text = `${name}, ${range.toFixed(1)} m`;
    });
    boxMaterial.opacity = presence;
  }, -1);

  const bottleGround = groundHeight(TARGETS.bottle.x, TARGETS.bottle.z);
  const malletGround = groundHeight(TARGETS.mallet.x, TARGETS.mallet.z);
  return (
    <>
      <points ref={points} geometry={cloud} material={material} frustumCulled={false} renderOrder={1} />
      <group ref={group}>
        <primitive
          object={bottle}
          position={[TARGETS.bottle.x, bottleGround + 0.11, TARGETS.bottle.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={0.13}
        />
        <primitive object={mallet} position={[TARGETS.mallet.x, malletGround + 0.05, TARGETS.mallet.z]} scale={0.18} />
        <primitive object={targets.post.object} />
      </group>
      {detections.map(({ id, center }, i) => (
        <lineSegments
          key={id}
          ref={(box) => {
            boxes.current[i] = box;
          }}
          geometry={boxGeometry}
          material={boxMaterial}
          position={center}
          renderOrder={2}
        />
      ))}
    </>
  );
}
