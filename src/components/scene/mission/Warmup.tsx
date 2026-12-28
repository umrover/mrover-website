import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

// Compiles shaders and uploads geometry while loading, so nothing hitches the first time it scrolls into view.
export function Warmup({ onReady }: { onReady?: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let isCurrent = true;
    const upload = (): void => {
      if (!isCurrent) return;
      const hidden: THREE.Object3D[] = [];
      const culled: THREE.Object3D[] = [];
      scene.traverse((node) => {
        if (!node.visible) hidden.push(node);
        if (node.frustumCulled) culled.push(node);
        node.visible = true;
        node.frustumCulled = false;
      });
      const target = new THREE.WebGLRenderTarget(1, 1);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      target.dispose();
      for (const node of hidden) node.visible = false;
      for (const node of culled) node.frustumCulled = true;
      onReady?.();
    };
    gl.compileAsync(scene, camera).then(upload, upload);
    return () => {
      isCurrent = false;
    };
  }, [gl, scene, camera, onReady]);
  return null;
}
