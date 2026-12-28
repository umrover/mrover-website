import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { accentOf, toWorld, useMission } from "../mission";
import { LOOKOUT, routePose } from "../missionWorld";
import { aimBeam, createBeam } from "../props";
import { presenceOf, progressOf } from "../shots";
import { drapePatch, patchVertexShader } from "./ground";

export function PositionFix() {
  const mission = useMission();
  const patch = useRef<THREE.Mesh>(null);
  const { geometry, material, baseline, rays } = useMemo(() => {
    const { x, z, yaw } = routePose(LOOKOUT);
    const accent = accentOf("localization");
    return {
      geometry: drapePatch(x, z, 7, 7, 0.02),
      baseline: createBeam(accent, 0.007, 0.16),
      rays: [-1, 1].flatMap((side) =>
        [
          [-0.9, 0.35],
          [0.35, -0.75],
          [0.55, 0.8],
        ].map(([dx, dz]) => ({ side, sky: new THREE.Vector3(dx, 1.6, dz), beam: createBeam(accent, 0.0035, 0.7) })),
      ),
      material: new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: accent },
          uCenter: { value: new THREE.Vector3(x, z, yaw) },
          uError: { value: 2 },
          uHeadingError: { value: 0.5 },
          uOpacity: { value: 0 },
        },
        vertexShader: patchVertexShader,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform vec3 uCenter;
          uniform float uError;
          uniform float uHeadingError;
          uniform float uOpacity;
          varying vec3 vWorld;
          float stroke(float distance, float width) {
            float soft = fwidth(distance);
            return 1.0 - smoothstep(width, width + soft * 1.5, abs(distance));
          }
          void main() {
            vec2 offset = vWorld.xz - uCenter.xy;
            float c = cos(uCenter.z), s = sin(uCenter.z);
            vec2 local = vec2(offset.x * c - offset.y * s, offset.x * s + offset.y * c);
            float ellipse = (length(local / vec2(1.0, 0.72)) - uError);
            float inside = 1.0 - smoothstep(-0.02, 0.02, ellipse);
            float range = length(local);
            float cone = abs(atan(local.y, local.x)) - uHeadingError;
            float ahead = smoothstep(0.75, 0.8, range) * (1.0 - smoothstep(1.9, 2.4, range));
            float sweep = (1.0 - smoothstep(0.0, 0.02, cone)) * ahead;
            float alpha = stroke(ellipse, 0.012) * 0.95 + inside * 0.13 + sweep * 0.5;
            gl_FragColor = vec4(uColor, alpha * uOpacity);
            #include <colorspace_fragment>
          }
        `,
      }),
    };
  }, []);

  useFrame(() => {
    const presence = presenceOf(mission.timeline, "localization");
    const converged = THREE.MathUtils.smoothstep(progressOf(mission.timeline, "localization"), 0.15, 0.7);
    if (patch.current) patch.current.visible = presence > 0.01;
    material.uniforms.uOpacity.value = presence;
    material.uniforms.uError.value = THREE.MathUtils.lerp(2.1, 0.62, converged);
    material.uniforms.uHeadingError.value = THREE.MathUtils.lerp(0.55, 0.035, converged);
    const { fix, "gps-left": left, "gps-right": right } = mission.marks;
    baseline.mesh.visible = presence > 0.01;
    baseline.material.uniforms.uOpacity.value = presence;
    baseline.material.uniforms.uShift.value = mission.seconds * 0.12;
    aimBeam(baseline, left.point, right.point);
    for (const { side, sky, beam } of rays) {
      beam.mesh.visible = presence > 0.01;
      beam.material.uniforms.uOpacity.value = presence * 0.45;
      beam.material.uniforms.uShift.value = mission.seconds * 0.9;
      const antenna = side < 0 ? left.point : right.point;
      aimBeam(beam, antenna.clone().add(sky), antenna);
    }
    fix.point.copy(toWorld(mission, 1.45, 0.05, 0));
    fix.opacity = presence;
    fix.text = converged > 0.85 ? "Position found" : "Finding position";
  }, -1);

  return (
    <>
      <mesh ref={patch} geometry={geometry} material={material} renderOrder={1} />
      <primitive object={baseline.mesh} />
      {rays.map(({ beam }) => (
        <primitive key={beam.mesh.uuid} object={beam.mesh} />
      ))}
    </>
  );
}
