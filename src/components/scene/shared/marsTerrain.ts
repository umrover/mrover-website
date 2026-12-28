import * as THREE from "three";
import type { CadLook } from "./cadModel";

// The valley floor exists twice, here for wheel contact and in GLSL below for drawing. Change both together.
export function groundHeight(x: number, z: number): number {
  return (
    0.07 * Math.sin(0.9 * x + 0.5 * Math.sin(0.7 * z)) +
    0.045 * Math.sin(1.7 * z + 1.3 * Math.sin(0.6 * x)) +
    0.018 * Math.sin(3.1 * x + 2.3 * z)
  );
}

export const SUN_DIRECTION = new THREE.Vector3(-0.4, 0.125, 0.9).normalize();

export const ROCK_LOOK: CadLook = {
  fill: "#4a291d",
  rim: "#7a5a48",
  line: "#000000",
  lineOpacity: 0,
  light: SUN_DIRECTION,
  depthFade: [0, 1],
};

const skyGlsl = /* glsl */ `
  uniform vec3 uSun;
  const vec3 ZENITH = vec3(0.0040, 0.0030, 0.0028);
  const vec3 HORIZON = vec3(0.200, 0.078, 0.034);
  const vec3 HALO = vec3(0.16, 0.36, 0.62);
  float dither(vec2 p) {
    return (fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }
  vec3 sky(vec3 direction) {
    float facing = max(dot(direction, uSun), 0.0);
    vec3 color = mix(HORIZON * (0.35 + 0.65 * facing), ZENITH, 1.0 - exp(-max(direction.y, 0.0) * 6.5));
    return color + HALO * (pow(facing, 26.0) * 0.32 + pow(facing, 260.0) * 0.55);
  }
`;

export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSun: { value: SUN_DIRECTION } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      ${skyGlsl}
      void main() {
        vec3 direction = normalize(vDirection);
        float disc = smoothstep(0.99992, 0.99997, dot(direction, uSun));
        gl_FragColor = vec4(sky(direction) + disc * vec3(1.0, 0.97, 0.92), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += dither(gl_FragCoord.xy);
      }
    `,
  });
}

interface TerrainOptions {
  // Ground scrolled under a rover that stays at the origin.
  travel?: { value: number };
  // Where the rover's shadow falls, for scenes that move the rover instead.
  shadow?: { value: THREE.Vector2 };
}

export function createTerrainMaterial({ travel, shadow }: TerrainOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: SUN_DIRECTION },
      uTravel: travel ?? { value: 0 },
      uTracks: { value: travel ? 1 : 0 },
      uShadow: shadow ?? { value: new THREE.Vector2() },
    },
    vertexShader: /* glsl */ `
      uniform float uTravel;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vHeight;

      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float valueNoise(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
          mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float ground(vec2 p) {
        return 0.07 * sin(0.9 * p.x + 0.5 * sin(0.7 * p.y))
          + 0.045 * sin(1.7 * p.y + 1.3 * sin(0.6 * p.x))
          + 0.018 * sin(3.1 * p.x + 2.3 * p.y);
      }
      float relief(vec2 p) {
        float distant = smoothstep(7.0, 40.0, abs(p.y));
        float n = 0.6 * valueNoise(p * 0.055) + 0.28 * valueNoise(p * 0.13 + 7.0) + 0.12 * valueNoise(p * 0.31);
        float mesa = smoothstep(0.50, 0.58, n) * 2.6 + smoothstep(0.62, 0.68, n) * 1.8;
        return ground(p) + distant * (mesa + n * 1.4);
      }
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 p = world.xz + vec2(uTravel, 0.0);
        float reach = 0.04 + 0.02 * length(position.xz);
        vHeight = relief(p);
        vNormal = vec3(
          vHeight - relief(p + vec2(reach, 0.0)),
          reach,
          vHeight - relief(p + vec2(0.0, reach))
        );
        world.y = vHeight;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTravel;
      uniform float uTracks;
      uniform vec2 uShadow;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vHeight;
      ${skyGlsl}

      float contour(float spacing) {
        float h = vHeight / spacing;
        float width = fwidth(h);
        float line = 1.0 - smoothstep(0.0, 1.3, abs(fract(h - 0.5) - 0.5) / width);
        return line * (1.0 - smoothstep(0.15, 0.5, width));
      }
      float wheelTracks() {
        float lane = min(abs(vWorld.z - 0.45), abs(vWorld.z + 0.45));
        float tread = 0.6 + 0.4 * step(0.5, fract((vWorld.x + uTravel) * 14.0));
        float behind = 1.0 - smoothstep(0.43, 0.46, vWorld.x);
        float fading = smoothstep(-9.0, -2.0, vWorld.x);
        return (1.0 - smoothstep(0.045, 0.06, lane)) * tread * behind * fading;
      }
      void main() {
        vec3 normal = normalize(vNormal);
        vec3 toFragment = vWorld - cameraPosition;
        float distance = length(toFragment);

        float sunlight = max(dot(normal, normalize(uSun + vec3(0.0, 0.14, 0.0))), 0.0);
        vec3 color = vec3(0.060, 0.021, 0.011) * (0.4 + 0.5 * normal.y + 3.2 * sunlight);

        vec3 lineColor = vec3(0.52, 0.17, 0.05);
        color += lineColor * contour(0.03) * 0.30 * (1.0 - smoothstep(5.0, 13.0, distance));
        color += lineColor * contour(0.35) * 0.45 * smoothstep(6.0, 14.0, distance);

        vec2 toSun = normalize(uSun.xz);
        float along = dot(vWorld.xz - uShadow, -toSun);
        float across = dot(vWorld.xz - uShadow, vec2(-toSun.y, toSun.x));
        float shadow = (1.0 - smoothstep(0.3, 0.85, abs(across))) * smoothstep(-0.7, 0.0, along) * (1.0 - smoothstep(0.4, 3.6, along));
        color *= 1.0 - 0.72 * shadow;
        color *= 1.0 - 0.45 * uTracks * wheelTracks();

        float haze = 1.0 - exp(-pow(distance * 0.021, 1.6));
        vec3 horizon = normalize(vec3(toFragment.x, 0.0, toFragment.z));
        gl_FragColor = vec4(mix(color, sky(horizon), haze), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += dither(gl_FragCoord.xy);
      }
    `,
  });
}

export function createTerrainGeometry(): THREE.BufferGeometry {
  const reach = 95;
  const geometry = new THREE.PlaneGeometry(2, 2, 260, 260).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  // Squaring the spacing keeps vertices dense under the rover and sparse at the horizon.
  const warp = (value: number): number => Math.sign(value) * value * value * reach;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, warp(position.getX(i)));
    position.setZ(i, warp(position.getZ(i)));
  }
  return geometry;
}
