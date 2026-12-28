import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import { accentOf, useMission } from "../mission";
import { COSTMAP, COSTS, GOAL, LOOKOUT, routeSamples, searchSpiral, WAYPOINT } from "../missionWorld";
import { presenceOf, progressOf } from "../shots";
import { createRibbonMaterial, drapePatch, drapeRibbon, patchVertexShader } from "./ground";

export function RoutePlan() {
  const mission = useMission();
  const group = useRef<THREE.Group>(null);
  const { patch, costMaterial, path, pathMaterial, spiral, spiralMaterial } = useMemo(() => {
    const { minX, minZ, columns, rows, cell } = COSTMAP;
    const costs = new THREE.DataTexture(COSTS, columns, rows, THREE.RedFormat, THREE.FloatType);
    costs.needsUpdate = true;
    const width = columns * cell;
    const depth = rows * cell;
    return {
      patch: drapePatch(minX + width / 2, minZ + depth / 2, width, depth, 0.03),
      path: drapeRibbon(routeSamples(LOOKOUT, GOAL), 0.13, 0.05),
      pathMaterial: createRibbonMaterial({ color: "#ffffff", opacity: 0.95, dash: 1, gap: 1.1 }),
      spiral: drapeRibbon(searchSpiral(3.6, 1.2), 0.06, 0.045),
      spiralMaterial: createRibbonMaterial({ color: accentOf("navigation"), opacity: 0.9, dash: 0.3, gap: 0.6 }),
      costMaterial: new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uCosts: { value: costs },
          uBounds: { value: new THREE.Vector4(minX, minZ, width, depth) },
          uCells: { value: new THREE.Vector2(columns, rows) },
          uReveal: { value: 0 },
          uOpacity: { value: 0 },
          uFree: { value: new THREE.Color("#2b6cc4") },
          uBlocked: { value: new THREE.Color("#ff6a2b") },
        },
        vertexShader: patchVertexShader,
        fragmentShader: /* glsl */ `
          uniform sampler2D uCosts;
          uniform vec4 uBounds;
          uniform vec2 uCells;
          uniform float uReveal;
          uniform float uOpacity;
          uniform vec3 uFree;
          uniform vec3 uBlocked;
          varying vec3 vWorld;
          void main() {
            vec2 cell = (vWorld.xz - uBounds.xy) / uBounds.zw * uCells;
            vec2 center = (floor(cell) + 0.5) / uCells;
            float cost = texture2D(uCosts, center).r;
            vec2 inCell = abs(fract(cell) - 0.5);
            float gap = 1.0 - smoothstep(0.40, 0.46, max(inCell.x, inCell.y));
            float reach = uReveal - (uBounds.z * center.x);
            if (reach < 0.0) discard;
            float front = 1.0 - smoothstep(0.0, 1.6, reach);
            vec3 color = mix(uFree, uBlocked, smoothstep(0.05, 0.6, cost));
            float alpha = mix(0.20, 0.62, smoothstep(0.0, 0.7, cost)) + front * 0.5;
            vec2 border = min(center, 1.0 - center) * uCells;
            alpha *= smoothstep(0.0, 6.0, min(border.x, border.y));
            gl_FragColor = vec4(color, alpha * gap * uOpacity);
            #include <colorspace_fragment>
          }
        `,
      }),
    };
  }, []);

  useFrame(() => {
    const presence = presenceOf(mission.timeline, "navigation");
    const played = progressOf(mission.timeline, "navigation");
    if (group.current) group.current.visible = presence > 0.01;
    costMaterial.uniforms.uOpacity.value = presence;
    costMaterial.uniforms.uReveal.value = THREE.MathUtils.smoothstep(played, 0, 0.3) * 21;
    pathMaterial.uniforms.uReveal.value = THREE.MathUtils.smoothstep(played, 0.05, 0.35) * (GOAL - LOOKOUT + 1);
    pathMaterial.uniforms.uOpacity.value = 0.95 * presence;
    spiralMaterial.uniforms.uReveal.value = THREE.MathUtils.smoothstep(played, 0.7, 1) * 40;
    spiralMaterial.uniforms.uOpacity.value = 0.9 * presence;
    const mark = mission.marks.waypoint;
    mark.point.set(WAYPOINT.x, groundHeight(WAYPOINT.x, WAYPOINT.y) + 0.1, WAYPOINT.y);
    mark.opacity = presence * (1 - THREE.MathUtils.smoothstep(played, 0.72, 0.85));
  }, -1);

  return (
    <group ref={group}>
      <mesh geometry={patch} material={costMaterial} renderOrder={1} frustumCulled={false} />
      <mesh geometry={path} material={pathMaterial} renderOrder={2} frustumCulled={false} />
      <mesh geometry={spiral} material={spiralMaterial} renderOrder={2} frustumCulled={false} />
    </group>
  );
}
