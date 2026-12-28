import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ErrorBoundary } from "./shared/ErrorBoundary";
import { createCadMaterials, useCadModel, type CadLook } from "./shared/cadModel";
import {
  createSkyMaterial,
  createTerrainGeometry,
  createTerrainMaterial,
  groundHeight,
  ROCK_LOOK,
  SUN_DIRECTION,
} from "./shared/marsTerrain";
import { createRoverRig, poseRover } from "./shared/roverRig";
import { useRenderLoop } from "./shared/useRenderLoop";

const DRIVE_SPEED = 0.32;
const INTRO_SECONDS = 2.2;
const MAX_STEP = 1 / 20;

const ROVER_LOOK: CadLook = {
  fill: "#2a2422",
  rim: "#8fc1f0",
  line: "#ffdcb8",
  lineOpacity: 0.42,
  light: SUN_DIRECTION.clone().add(new THREE.Vector3(0.3, 0.5, -0.2)),
  depthFade: [4.2, 7],
};

interface Travel {
  value: number;
}

interface SceneProps {
  travel: Travel;
}

function Rover({ travel }: SceneProps) {
  const { scene, materials } = useCadModel("rover", ROVER_LOOK);
  const root = useRef<THREE.Group>(null);
  const intro = useRef(0);

  const rig = useMemo(() => createRoverRig(scene), [scene]);

  useFrame((_, delta) => {
    if (!root.current) return;
    intro.current = Math.min(1, intro.current + Math.min(delta, MAX_STEP) / INTRO_SECONDS);
    materials.clipAbove.value = THREE.MathUtils.lerp(-0.2, 2.1, THREE.MathUtils.smootherstep(intro.current, 0, 1));
    poseRover(rig, root.current, (x, z) => groundHeight(travel.value + x, z), travel.value);
  });

  return (
    <group ref={root}>
      <primitive object={scene} />
    </group>
  );
}

function Rocks({ travel }: SceneProps) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const count = 130;
  const span = 30;
  const rocks = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const side = Math.random() < 0.35 ? -1 : 1;
        const size = 0.02 + 0.13 * Math.random() ** 4;
        return {
          x: Math.random() * span,
          z: side * (0.8 + size + Math.random() * 13),
          scale: new THREE.Vector3(size * 1.3, size * (0.6 + Math.random() * 0.4), size),
          rotation: new THREE.Quaternion().setFromEuler(
            new THREE.Euler(Math.random(), Math.random() * 6, Math.random()),
          ),
        };
      }),
    [],
  );
  const material = useMemo(() => createCadMaterials({ ...ROCK_LOOK, fill: "#41241a" }).fill, []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const position = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (!mesh.current) return;
    rocks.forEach((rock, i) => {
      const x = THREE.MathUtils.euclideanModulo(rock.x - travel.value, span) - span / 2;
      position.set(x, groundHeight(travel.value + x, rock.z) + rock.scale.y * 0.3, rock.z);
      mesh.current?.setMatrixAt(i, matrix.compose(position, rock.rotation, rock.scale));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} material={material} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
    </instancedMesh>
  );
}

function Landscape({ travel }: SceneProps) {
  const sky = useMemo(createSkyMaterial, []);
  const terrain = useMemo(() => createTerrainMaterial({ travel }), [travel]);
  const geometry = useMemo(createTerrainGeometry, []);
  return (
    <>
      <mesh material={sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[100, 32, 16]} />
      </mesh>
      <mesh material={terrain} geometry={geometry} frustumCulled={false} />
    </>
  );
}

function CameraRig({ travel }: SceneProps) {
  const pointer = useRef({ x: 0, y: 0 });
  const size = useThree((state) => state.size);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const onPointerMove = (event: PointerEvent): void => {
      pointer.current.x = event.clientX / window.innerWidth - 0.5;
      pointer.current.y = event.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  const eased = useRef({ x: 0, y: 0, scroll: 0 });

  useFrame(({ camera }, rawDelta) => {
    const delta = Math.min(rawDelta, MAX_STEP);
    travel.value += delta * DRIVE_SPEED;

    const scroll = THREE.MathUtils.clamp(window.scrollY / size.height, 0, 1);
    eased.current.x = THREE.MathUtils.damp(eased.current.x, pointer.current.x, 2.5, delta);
    eased.current.y = THREE.MathUtils.damp(eased.current.y, pointer.current.y, 2.5, delta);
    eased.current.scroll = THREE.MathUtils.damp(eased.current.scroll, scroll, 7, delta);

    const portrait = size.width / size.height < 0.95;
    const azimuth = -0.9 - eased.current.x * 0.22 + eased.current.scroll * 0.35;
    const distance = (portrait ? 7.4 : 5.6) + eased.current.scroll * 1.4;
    camera.position.set(
      Math.cos(azimuth) * distance,
      0.82 + eased.current.y * 0.3 + eased.current.scroll * 1.5,
      Math.sin(azimuth) * distance,
    );
    camera.lookAt(0, 0.82, 0);
    if (camera instanceof THREE.PerspectiveCamera) {
      const shiftX = portrait ? 0 : -0.19 * size.width;
      const shiftY = portrait ? 0.14 * size.height : -0.02 * size.height;
      camera.setViewOffset(size.width, size.height, shiftX, shiftY, size.width, size.height);
    }
  }, -1);

  return null;
}

export function HeroScene() {
  const container = useRef<HTMLDivElement>(null);
  const travel = useMemo<Travel>(() => ({ value: 3 }), []);
  const frameloop = useRenderLoop(container);

  return (
    <div ref={container} className="scene-enter absolute inset-0" aria-hidden="true">
      <ErrorBoundary>
        <Canvas
          flat
          dpr={[1, 1.75]}
          frameloop={frameloop}
          camera={{ fov: 30, near: 0.1, far: 220 }}
          gl={{ powerPreference: "high-performance" }}
        >
          <CameraRig travel={travel} />
          <Landscape travel={travel} />
          <Rocks travel={travel} />
          <ErrorBoundary>
            <Suspense fallback={null}>
              <Rover travel={travel} />
            </Suspense>
          </ErrorBoundary>
        </Canvas>
      </ErrorBoundary>
    </div>
  );
}
