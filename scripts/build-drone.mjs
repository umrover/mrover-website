#!/usr/bin/env node
// Separate from merge-urdf.mjs, which does not handle the mesh scale and visual origins in the drone URDF.
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { center, mergeDocuments, unpartition } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "draco3d.decoder": await draco3d.createDecoderModule(),
  "draco3d.encoder": await draco3d.createEncoderModule(),
});

const Q90X = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // rpy 1.5708 0 0
const CORNERS = [
  [17.8, 17.8, 6],
  [-17.8, 17.8, 6],
  [17.8, -17.8, 6],
  [-17.8, -17.8, 6],
];

const drone = await io.read("models/drone_body.glb");
const prop = await io.read("models/drone_propeller.glb");
mergeDocuments(drone, prop);

const root = drone.getRoot();
const scenes = root.listScenes();
const bodyScene = scenes[0];
const propScene = scenes[scenes.length - 1];

let propMesh = null;
const findMesh = (n) => {
  if (n.getMesh()) propMesh = n.getMesh();
  n.listChildren().forEach(findMesh);
};
propScene.listChildren().forEach(findMesh);
if (!propMesh) throw new Error("propeller mesh not found");

// The 0.1 is the mesh scale from the URDF.
const bodyX = drone.createNode("bodyX").setRotation(Q90X).setScale([0.1, 0.1, 0.1]);
for (const c of [...bodyScene.listChildren()]) {
  bodyScene.removeChild(c);
  bodyX.addChild(c);
}
bodyScene.addChild(bodyX);

for (const [x, y, z] of CORNERS) {
  bodyScene.addChild(drone.createNode("prop").setTranslation([x, y, z]).setRotation(Q90X).setMesh(propMesh));
}

for (const s of root.listScenes()) if (s !== bodyScene) s.dispose();
root.setDefaultScene(bodyScene);
await drone.transform(center({ pivot: "center" }));
const b = getBounds(bodyScene);
const s = 2 / Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
const fit = drone.createNode("fit").setScale([s, s, s]);
for (const c of [...bodyScene.listChildren()]) {
  bodyScene.removeChild(c);
  fit.addChild(c);
}
bodyScene.addChild(fit);

await drone.transform(unpartition()); // GLB needs a single buffer
await io.write("models/drone.glb", drone);
console.log("Wrote models/drone.glb (body + 4 propellers, fit + centered)");
