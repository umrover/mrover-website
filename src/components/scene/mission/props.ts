import * as THREE from "three";
import type { CadMaterials } from "@/components/scene/shared/cadModel";
import { dress } from "./mission";

interface CadProp {
  object: THREE.Group;
  materials: CadMaterials;
}

export type Point = [x: number, y: number, z: number];

type Piece = [geometry: THREE.BufferGeometry, position: Point, rotation?: Point];

function buildProp(pieces: Piece[]): CadProp {
  const object = new THREE.Group();
  for (const [geometry, position, rotation] of pieces) {
    const piece = new THREE.Group();
    piece.add(new THREE.Mesh(geometry), new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30)));
    piece.position.set(...position);
    if (rotation) piece.rotation.set(...rotation);
    object.add(piece);
  }
  return { object, materials: dress(object) };
}

const grid = (columns: number, rows: number, pitch: number): [x: number, z: number][] =>
  Array.from({ length: columns * rows }, (_, i) => [
    ((i % columns) - (columns - 1) / 2) * pitch,
    (Math.floor(i / columns) - (rows - 1) / 2) * pitch,
  ]);

// Stand-in until the Power team exports their pack: a generic block of cylindrical cells.
export function createBatteryPlaceholder(): CadProp {
  const cell = new THREE.CylinderGeometry(0.0105, 0.0105, 0.068, 14);
  const plate = new THREE.BoxGeometry(0.15, 0.008, 0.244);
  return buildProp([
    [plate, [0, 0.004, 0]],
    [plate, [0, 0.082, 0]],
    ...grid(6, 10, 0.0235).map(([x, z]): Piece => [cell, [x, 0.043, z]]),
    [new THREE.BoxGeometry(0.03, 0.016, 0.06), [0, 0.094, 0.07]],
  ]);
}

export function createPayloadRails(): CadProp {
  const rail = new THREE.BoxGeometry(0.42, 0.02, 0.02);
  return buildProp([-1, 1].map((side): Piece => [rail, [0.27, 0.488, side * 0.09]]));
}

export function createBaseStation(height: number): CadProp {
  const leg = new THREE.CylinderGeometry(0.018, 0.018, 1.25, 8);
  const legs = [0, 1, 2].map((i): Piece => {
    const angle = (i / 3) * Math.PI * 2;
    return [leg, [Math.cos(angle) * 0.3, 0.56, Math.sin(angle) * 0.3], [0, -angle, 0.5]];
  });
  return buildProp([
    [new THREE.CylinderGeometry(0.025, 0.025, height, 10), [0, height / 2, 0]],
    ...legs,
    [new THREE.BoxGeometry(0.09, 0.62, 0.34), [0.05, height, 0], [0, -0.85, 0]],
    [new THREE.BoxGeometry(0.62, 0.34, 0.42), [0.5, 0.2, 0.75]],
  ]);
}

export function createTagPost(): CadProp {
  return buildProp([
    [new THREE.BoxGeometry(0.03, 0.67, 0.03), [0, 0.335, 0]],
    [new THREE.BoxGeometry(0.02, 0.3, 0.3), [0, 0.82, 0]],
  ]);
}

// ArUco 4x4 tag 0, the marker in the team's simulator. 1 is white.
const TAG_BITS = ["1011", "0101", "0011", "0010"];

export function createTagFace(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const cells = 8;
  const pixels = new Uint8Array(cells * cells * 4).fill(255);
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const isBorder = row === 0 || column === 0 || row === cells - 1 || column === cells - 1;
      const isWhite = isBorder || TAG_BITS[row - 2]?.[column - 2] === "1";
      pixels.fill(isWhite ? 215 : 12, (row * cells + column) * 4, (row * cells + column) * 4 + 3);
    }
  }
  const texture = new THREE.DataTexture(pixels, cells, cells);
  texture.flipY = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
  );
}

export interface Flow {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

function createFlowMaterial(color: THREE.Color, length: number, dash: number, along: "x" | "y"): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    // Drawn through the bodywork so the route stays readable.
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: color },
      uOpacity: { value: 0 },
      uShift: { value: 0 },
      uLength: { value: length },
      uDash: { value: dash },
    },
    vertexShader: /* glsl */ `
      varying float vAlong;
      void main() {
        vAlong = uv.${along};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uShift;
      uniform float uLength;
      uniform float uDash;
      varying float vAlong;
      void main() {
        float phase = fract((vAlong * uLength - uShift) / uDash);
        float pulse = smoothstep(0.35, 1.0, phase) * (1.0 - smoothstep(0.96, 1.0, phase));
        gl_FragColor = vec4(uColor, uOpacity * (0.16 + 0.84 * pulse));
        #include <colorspace_fragment>
      }
    `,
  });
}

export const wireCurve = (points: Point[]): THREE.CatmullRomCurve3 =>
  new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point)),
    false,
    "catmullrom",
    0.15,
  );

export function createFlow(points: Point[], color: THREE.Color, radius = 0.005, dash = 0.22): Flow {
  const curve = wireCurve(points);
  const material = createFlowMaterial(color, curve.getLength(), dash, "x");
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, radius, 6), material);
  mesh.renderOrder = 3;
  return { mesh, material };
}

export function runFlow({ mesh, material }: Flow, opacity: number, shift: number): void {
  mesh.visible = opacity > 0.01;
  material.uniforms.uOpacity.value = opacity;
  material.uniforms.uShift.value = shift;
}

export function createBeam(color: THREE.Color, radius: number, dash: number): Flow {
  const geometry = new THREE.CylinderGeometry(radius, radius, 1, 6, 1, true).translate(0, 0.5, 0);
  const material = createFlowMaterial(color, 1, dash, "y");
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, material };
}

const UP = new THREE.Vector3(0, 1, 0);
const span = new THREE.Vector3();

export function aimBeam({ mesh, material }: Flow, from: THREE.Vector3, to: THREE.Vector3): void {
  span.subVectors(to, from);
  const length = span.length();
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(UP, span.normalize());
  mesh.scale.set(1, length, 1);
  material.uniforms.uLength.value = length;
}
