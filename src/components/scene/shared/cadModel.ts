import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  varying float vDepth;
  void main() {
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    vec4 view = viewMatrix * world;
    vWorld = world.xyz;
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;

const clipToScan = /* glsl */ `
  uniform float uClipBelow;
  uniform float uClipAbove;
  varying vec3 vWorld;
  varying float vDepth;
  #ifdef CUTAWAY
    uniform mat4 uToModel;
    uniform vec3 uCutMin;
    uniform vec3 uCutMax;
    uniform float uCutOpen;
    // The box is mirrored across x = 0, and opens from the bottom up.
    bool isCutAway() {
      vec3 point = (uToModel * vec4(vWorld, 1.0)).xyz;
      point.x = abs(point.x);
      vec3 top = vec3(uCutMax.x, mix(uCutMin.y, uCutMax.y, uCutOpen), uCutMax.z);
      return all(greaterThan(point, uCutMin)) && all(lessThan(point, top));
    }
  #endif
  float scanGlow() {
    #ifdef CUTAWAY
      if (isCutAway()) discard;
    #endif
    if (vWorld.y < uClipBelow || vWorld.y > uClipAbove) discard;
    float edge = min(vWorld.y - uClipBelow, uClipAbove - vWorld.y);
    return 1.0 - smoothstep(0.0, 0.07, edge);
  }
`;

const fillShader = /* glsl */ `
  uniform vec3 uFill;
  uniform vec3 uRim;
  uniform vec3 uLight;
  ${clipToScan}
  void main() {
    float glow = scanGlow();
    vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 toCamera = normalize(cameraPosition - vWorld);
    float key = max(dot(normal, uLight), 0.0);
    float rim = pow(1.0 - abs(dot(normal, toCamera)), 3.0);
    vec3 color = uFill * (0.45 + 0.25 * normal.y + 1.6 * key) + uRim * (rim * 0.12 + key * 0.1 + glow * 0.5);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const lineShader = /* glsl */ `
  uniform vec3 uLine;
  uniform float uLineOpacity;
  uniform vec2 uDepthFade;
  ${clipToScan}
  void main() {
    float glow = scanGlow();
    float near = 1.0 - smoothstep(uDepthFade.x, uDepthFade.y, vDepth);
    gl_FragColor = vec4(uLine * (1.0 + glow), uLineOpacity * mix(0.25, 1.0, near) + glow * 0.4);
    #include <colorspace_fragment>
  }
`;

export interface CadLook {
  fill: THREE.ColorRepresentation;
  rim: THREE.ColorRepresentation;
  line: THREE.ColorRepresentation;
  lineOpacity: number;
  light: THREE.Vector3;
  depthFade: [number, number];
}

interface Cutaway {
  uToModel: { value: THREE.Matrix4 };
  uCutMin: { value: THREE.Vector3 };
  uCutMax: { value: THREE.Vector3 };
  uCutOpen: { value: number };
}

export function cutAway({ fill, line }: CadMaterials, min: THREE.Vector3, max: THREE.Vector3): Cutaway {
  const cutaway: Cutaway = {
    uToModel: { value: new THREE.Matrix4() },
    uCutMin: { value: min },
    uCutMax: { value: max },
    uCutOpen: { value: 0 },
  };
  for (const material of [fill, line]) {
    material.defines.CUTAWAY = "";
    Object.assign(material.uniforms, cutaway);
  }
  return cutaway;
}

export interface CadMaterials {
  fill: THREE.ShaderMaterial;
  line: THREE.ShaderMaterial;
  clipBelow: { value: number };
  clipAbove: { value: number };
}

export function createCadMaterials(look: CadLook): CadMaterials {
  const clipBelow = { value: -1e3 };
  const clipAbove = { value: 1e3 };
  const fill = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: fillShader,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 2,
    uniforms: {
      uFill: { value: new THREE.Color(look.fill) },
      uRim: { value: new THREE.Color(look.rim) },
      uLight: { value: look.light.clone().normalize() },
      uClipBelow: clipBelow,
      uClipAbove: clipAbove,
    },
  });
  const line = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: lineShader,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uLine: { value: new THREE.Color(look.line) },
      uLineOpacity: { value: look.lineOpacity },
      uDepthFade: { value: new THREE.Vector2(...look.depthFade) },
      uClipBelow: clipBelow,
      uClipAbove: clipAbove,
    },
  });
  return { fill, line, clipBelow, clipAbove };
}

interface CadModel {
  scene: THREE.Group;
  materials: CadMaterials;
}

export function useCadScene(name: string): THREE.Group {
  return useLoader(GLTFLoader, `/models/${name}.glb`, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  }).scene;
}

export function applyCadMaterials(root: THREE.Object3D, materials: CadMaterials): void {
  root.traverse((node) => {
    if (node instanceof THREE.LineSegments) node.material = materials.line;
    else if (node instanceof THREE.Mesh) node.material = materials.fill;
  });
}

export function useCadModel(name: string, look: CadLook): CadModel {
  const scene = useCadScene(name);
  return useMemo(() => {
    const materials = createCadMaterials(look);
    applyCadMaterials(scene, materials);
    return { scene, materials };
  }, [scene, look]);
}
