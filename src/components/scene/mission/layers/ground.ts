import * as THREE from "three";
import { groundHeight } from "@/components/scene/shared/marsTerrain";

export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export const settle = (point: THREE.Vector3, lift = 0): THREE.Vector3 =>
  point.setY(groundHeight(point.x, point.z) + lift);

// length replaces the measured distance, so wheel tracks line up with how far the rover has driven.
export function drapeRibbon(
  points: THREE.Vector3[],
  width: number,
  lift: number,
  length?: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const along: number[] = [];
  const indices: number[] = [];
  let travelled = 0;
  points.forEach((point, i) => {
    const before = points[Math.max(i - 1, 0)];
    const after = points[Math.min(i + 1, points.length - 1)];
    const side = new THREE.Vector3(before.z - after.z, 0, after.x - before.x).normalize().multiplyScalar(width / 2);
    if (i > 0) travelled += Math.hypot(point.x - before.x, point.z - before.z);
    for (const direction of [-1, 1]) {
      const edge = settle(point.clone().addScaledVector(side, direction), lift);
      positions.push(edge.x, edge.y, edge.z);
      along.push(length === undefined ? travelled : (length * i) / (points.length - 1));
    }
    if (i > 0) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  geometry.setIndex(indices);
  return geometry;
}

export function drapePatch(x: number, z: number, width: number, depth: number, lift: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, depth, Math.ceil(width * 5), Math.ceil(depth * 5));
  geometry.rotateX(-Math.PI / 2).translate(x, 0, z);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    position.setY(i, groundHeight(position.getX(i), position.getZ(i)) + lift);
  }
  return geometry;
}

interface RibbonStyle {
  color: THREE.ColorRepresentation;
  opacity: number;
  dash: number;
  gap: number;
}

export function createRibbonMaterial({ color, opacity, dash, gap }: RibbonStyle): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uReveal: { value: 0 },
      uDash: { value: new THREE.Vector2(dash, gap) },
    },
    vertexShader: /* glsl */ `
      attribute float aAlong;
      varying float vAlong;
      void main() {
        vAlong = aAlong;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uReveal;
      uniform vec2 uDash;
      varying float vAlong;
      void main() {
        if (vAlong > uReveal) discard;
        float solid = 1.0 - step(uDash.y, fract(vAlong / uDash.x)) * 0.75;
        gl_FragColor = vec4(uColor, uOpacity * solid);
        #include <colorspace_fragment>
      }
    `,
  });
}

export const patchVertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
