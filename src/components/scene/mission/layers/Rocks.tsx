import { useMemo } from "react";
import * as THREE from "three";
import { createCadMaterials } from "@/components/scene/shared/cadModel";
import { groundHeight, ROCK_LOOK } from "@/components/scene/shared/marsTerrain";
import { ROCKS, ROUTE_END, routeSamples } from "../missionWorld";
import { seededRandom } from "./ground";

function createRockGeometry(random: () => number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");
  const dents = new Map<string, number>();
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const key = vertex
      .toArray()
      .map((value) => value.toFixed(2))
      .join();
    const dent = dents.get(key) ?? 0.78 + random() * 0.4;
    dents.set(key, dent);
    vertex.multiplyScalar(dent);
    position.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  return geometry;
}

export function Rocks() {
  const { geometry, material, matrices } = useMemo(() => {
    const random = seededRandom(7);
    const route = routeSamples(0, ROUTE_END).filter((_, i) => i % 4 === 0);
    const place = (x: number, z: number, scale: THREE.Vector3): THREE.Matrix4 =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, groundHeight(x, z) + scale.y * 0.25, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 0.5, random() * 6, random() * 0.5)),
        scale,
      );
    const matrices = ROCKS.map(({ x, z, radius }) => place(x, z, new THREE.Vector3(radius, radius * 0.85, radius)));
    while (matrices.length < 260) {
      const x = -14 + random() * 56;
      const z = -11 + random() * 22;
      const size = 0.02 + 0.13 * random() ** 4;
      if (route.some((point) => Math.hypot(point.x - x, point.z - z) < 0.72 + size)) continue;
      matrices.push(place(x, z, new THREE.Vector3(size * 1.3, size * (0.6 + random() * 0.4), size)));
    }
    return { geometry: createRockGeometry(random), material: createCadMaterials(ROCK_LOOK).fill, matrices };
  }, []);

  return (
    <instancedMesh
      ref={(mesh) => {
        if (!mesh) return;
        matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        mesh.instanceMatrix.needsUpdate = true;
      }}
      args={[geometry, material, matrices.length]}
      frustumCulled={false}
    />
  );
}
