import { lazy, Suspense, useState } from "react";
import { preload } from "react-dom";

const MissionStage = lazy(() => import("./MissionStage").then(({ MissionStage }) => ({ default: MissionStage })));

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

function isDataLimited(): boolean {
  const { connection } = navigator as Navigator & { connection?: NetworkInformation };
  return connection?.saveData === true || /2g$/.test(connection?.effectiveType ?? "");
}

// The text works on its own, so slow connections and data saver only get the 3D scene when they ask for it.
export function StageGate() {
  const [isOpen, setOpen] = useState(() => !isDataLimited());
  if (!isOpen) {
    return (
      <div className="stage-status">
        <button type="button" className="button pointer-events-auto" onClick={() => setOpen(true)}>
          Load the 3D rover (1.2 MB)
        </button>
      </div>
    );
  }
  preload("/models/rover.glb", { as: "fetch", crossOrigin: "anonymous" });
  return (
    <Suspense fallback={<p className="stage-status">Loading the rover</p>}>
      <MissionStage />
    </Suspense>
  );
}
