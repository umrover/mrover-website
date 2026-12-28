#!/usr/bin/env node
// Bakes models/*.glb into the display meshes in public/models: a decimated fill plus precomputed crease edges.
// Usage: bun run models [name...]

import { readdirSync, mkdirSync, statSync } from "node:fs";
import { Document, NodeIO, Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { quantize } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { BufferAttribute, BufferGeometry, EdgesGeometry, Matrix4, Vector3 } from "three";

const SOURCE_DIR = "models";
const OUTPUT_DIR = "public/models";
// Source files the site does not load.
const SKIPPED = new Set(["drone_body", "drone_propeller", "arm", "chassis", "suspension"].map((name) => `${name}.glb`));

const DEFAULTS = { angle: 28, triangles: 24000, error: 0.004, minPart: 0.025 };
const OVERRIDES = {
  rover: { triangles: 60000, minPart: 0.03, error: 0.003 },
  science_payload: { triangles: 14000 },
  drone: { triangles: 12000 },
  science_board: { triangles: 16000, angle: 30, minPart: 0.009 },
  nalgene: { triangles: 5000, angle: 24 },
};

const WHEEL_LINK = /^(front|center|back)_(left|right)_wheel_link$/;

function roverPart(linkName) {
  const wheel = linkName.match(WHEEL_LINK);
  if (wheel) return `wheel_${wheel[2]}_${wheel[1]}`;
  if (linkName.startsWith("left_")) return "side_left";
  if (linkName.startsWith("right_")) return "side_right";
  return linkName.replace(/_link$/, "").replace("arm_gripper", "gripper");
}

const ARM_CHAIN = ["arm_a", "arm_b", "arm_c", "arm_d", "arm_e", "gripper"];
const CHASSIS_PARTS = ["chassis", "lid", "mast", "camera", "gps_left", "gps_right", "antenna", "zed"];
const PARENTS = new Map([
  ...CHASSIS_PARTS.map((part) => [part, "body"]),
  ...ARM_CHAIN.map((part, i) => [part, ARM_CHAIN[i - 1] ?? "body"]),
]);

// The CAD export merges the whole chassis into one mesh, so its shells are sorted by where they sit, in centimetres.
function chassisPart({ min, max }) {
  if (max.x < -1 && max.z < -31.7) return "gps_left";
  if (max.x < -1 && min.z > 31.7) return "gps_right";
  if (min.y > 108) return "antenna";
  if (max.y - min.y > 60) return "mast";
  if (min.y > 78 && max.y < 92) return "camera";
  if (max.x > 33 && min.x > 25) return "zed";
  if (min.y > 48.05) return "lid";
  return "chassis";
}

function splitChassis(parts) {
  const { positions, indices } = parts.get("chassis");
  parts.delete("chassis");
  const welded = weld(positions, 1e-3);
  const merged = indices.map((index) => welded.remap[index]);
  const boxOf = shellBounds(welded.positions, merged);
  for (const name of CHASSIS_PARTS) parts.set(name, { positions: welded.positions, indices: [] });
  for (let i = 0; i < merged.length; i += 3) {
    parts.get(chassisPart(boxOf(merged[i]))).indices.push(merged[i], merged[i + 1], merged[i + 2]);
  }
}

// The auger is the one long thin shell, kept separate so it can plunge while the frame stays mounted.
function splitAuger(parts, tolerance) {
  const { positions, indices } = parts.get("body");
  const welded = weld(positions, tolerance);
  const merged = indices.map((index) => welded.remap[index]);
  const boxOf = shellBounds(welded.positions, merged);
  const pivot = new Vector3();
  for (const name of ["body", "auger"]) parts.set(name, { positions: welded.positions, indices: [] });
  for (let i = 0; i < merged.length; i += 3) {
    const { min, max } = boxOf(merged[i]);
    const isAuger = max.y - min.y > 10 * Math.max(max.x - min.x, max.z - min.z);
    if (isAuger) pivot.addVectors(min, max).multiplyScalar(0.5);
    parts.get(isAuger ? "auger" : "body").indices.push(merged[i], merged[i + 1], merged[i + 2]);
  }
  return pivot;
}

function weld(positions, tolerance) {
  const ids = new Map();
  const unique = [];
  const remap = new Uint32Array(positions.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const x = positions[i * 3],
      y = positions[i * 3 + 1],
      z = positions[i * 3 + 2];
    const key = `${Math.round(x / tolerance)},${Math.round(y / tolerance)},${Math.round(z / tolerance)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = unique.length / 3;
      ids.set(key, id);
      unique.push(x, y, z);
    }
    remap[i] = id;
  }
  return { positions: new Float32Array(unique), remap };
}

function shellBounds(positions, indices) {
  const parent = Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    parent[find(indices[i + 1])] = find(indices[i]);
    parent[find(indices[i + 2])] = find(indices[i]);
  }
  const bounds = new Map();
  for (let i = 0; i < parent.length; i++) {
    const root = find(i);
    const point = new Vector3().fromArray(positions, i * 3);
    const box = bounds.get(root);
    if (box) {
      box.min.min(point);
      box.max.max(point);
    } else bounds.set(root, { min: point.clone(), max: point.clone() });
  }
  return (index) => bounds.get(find(index));
}

// Bolts and washers read as noise at display size, so drop connected shells below minDiagonal.
function dropSmallShells(positions, indices, minDiagonal) {
  const boxOf = shellBounds(positions, indices);
  return indices.filter((_, i) => {
    const box = boxOf(indices[i - (i % 3)]);
    return box.min.distanceTo(box.max) >= minDiagonal;
  });
}

function indexedGeometry(positions, indices) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
}

function compact(positions, indices) {
  const remap = new Map();
  const kept = [];
  const compacted = indices.map((index) => {
    if (!remap.has(index)) {
      remap.set(index, kept.length / 3);
      kept.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
    }
    return remap.get(index);
  });
  return { positions: new Float32Array(kept), indices: compacted };
}

function collectParts(document, isRover) {
  const parts = new Map();
  const propPivots = new Map();
  const visit = (node, partName) => {
    let name = partName;
    if (isRover && node.getName().endsWith("_link")) name = roverPart(node.getName());
    if (node.getName() === "prop") {
      name = `prop_${propPivots.size}`;
      propPivots.set(name, node.getWorldTranslation());
    }
    const mesh = node.getMesh();
    if (mesh) {
      if (!parts.has(name)) parts.set(name, { positions: [], indices: [], lines: [] });
      const part = parts.get(name);
      const matrix = new Matrix4().fromArray(node.getWorldMatrix());
      for (const primitive of mesh.listPrimitives()) {
        const position = primitive.getAttribute("POSITION");
        const offset = part.positions.length / 3;
        const point = [];
        for (let i = 0; i < position.getCount(); i++) {
          const world = new Vector3().fromArray(position.getElement(i, point)).applyMatrix4(matrix);
          part.positions.push(world.x, world.y, world.z);
        }
        const indices = primitive.getIndices();
        const count = indices ? indices.getCount() : position.getCount();
        if (primitive.getMode() === Primitive.Mode.LINES) {
          part.lines.push(...part.positions.splice(offset * 3));
          continue;
        }
        for (let i = 0; i < count; i++) part.indices.push(offset + (indices ? indices.getScalar(i) : i));
      }
    }
    node.listChildren().forEach((child) => visit(child, name));
  };
  document
    .getRoot()
    .listScenes()[0]
    .listChildren()
    .forEach((node) => visit(node, "body"));
  return { parts, propPivots };
}

// Pivots come from the link origins, so wheels, rockers and arm joints turn about their real axles.
function roverPivots(document) {
  const pivots = new Map();
  for (const node of document.getRoot().listNodes()) {
    const name = node.getName();
    if (WHEEL_LINK.test(name)) pivots.set(roverPart(name), node.getWorldTranslation());
    if (/^(left|right)_rocker_link$/.test(name) || /^arm_\w+_link$/.test(name))
      pivots.set(roverPart(name), node.getWorldTranslation());
  }
  return pivots;
}

async function bake(io, name) {
  const options = { ...DEFAULTS, ...OVERRIDES[name] };
  const source = await io.read(`${SOURCE_DIR}/${name}.glb`);
  const isRover = name === "rover";
  const { parts, propPivots } = collectParts(source, isRover);
  const pivots = isRover ? roverPivots(source) : propPivots;

  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  let sourceTriangles = 0;
  for (const part of parts.values()) {
    sourceTriangles += part.indices.length / 3;
    for (let i = 0; i < part.positions.length; i += 3) {
      const point = new Vector3().fromArray(part.positions, i);
      min.min(point);
      max.max(point);
    }
  }
  const size = min.distanceTo(max);
  // The rover keeps ground at y=0 in metres; everything else is centred in a unit sphere.
  const scale = isRover ? 0.01 : 2 / size;
  const center = isRover ? new Vector3((min.x + max.x) / 2 - 20, 0, 0) : min.clone().add(max).multiplyScalar(0.5);

  if (isRover) splitChassis(parts);
  if (name === "science_payload") pivots.set("auger", splitAuger(parts, size * 1e-5).toArray());

  const output = new Document();
  const buffer = output.createBuffer();
  const scene = output.createScene(name);
  const accessor = (array, type) => output.createAccessor().setBuffer(buffer).setArray(array).setType(type);
  const nodes = new Map();
  if (isRover) {
    nodes.set("body", output.createNode("body"));
    scene.addChild(nodes.get("body"));
  }
  let triangles = 0;
  let segments = 0;

  const pivotOf = (partName) => new Vector3().fromArray(pivots.get(partName) ?? center.toArray());
  for (const [partName, part] of parts) {
    const pivot = pivotOf(partName);
    const welded = weld(part.positions, size * 1e-5);
    let indices = Uint32Array.from(part.indices, (index) => welded.remap[index]);
    indices = dropSmallShells(welded.positions, indices, size * options.minPart);
    const target = Math.floor((options.triangles * part.indices.length) / 3 / sourceTriangles) * 3;
    const [simplified] = MeshoptSimplifier.simplify(
      indices,
      welded.positions,
      3,
      Math.min(target, indices.length),
      options.error,
    );
    const local = welded.positions.map((value, i) => (value - pivot.getComponent(i % 3)) * scale);
    const fill = compact(local, simplified);
    const edgePositions = new EdgesGeometry(indexedGeometry(fill.positions, fill.indices), options.angle).getAttribute(
      "position",
    ).array;
    const drawn = (part.lines ?? []).map((value, i) => (value - pivot.getComponent(i % 3)) * scale);
    const edges = weld([...edgePositions, ...drawn], size * scale * 1e-5);

    const mesh = output
      .createMesh(partName)
      .addPrimitive(
        output
          .createPrimitive()
          .setAttribute("POSITION", accessor(fill.positions, "VEC3"))
          .setIndices(accessor(fill.indices, "SCALAR")),
      )
      .addPrimitive(
        output
          .createPrimitive()
          .setMode(Primitive.Mode.LINES)
          .setAttribute("POSITION", accessor(edges.positions, "VEC3"))
          .setIndices(accessor(edges.remap, "SCALAR")),
      );
    const parentName = isRover ? PARENTS.get(partName) : undefined;
    const translation = pivot.sub(parentName ? pivotOf(parentName) : center).multiplyScalar(scale);
    const node = output
      .createNode(partName)
      .addChild(output.createNode().setMesh(mesh))
      .setTranslation(translation.toArray());
    nodes.set(partName, node);
    (nodes.get(parentName) ?? scene).addChild(node);
    triangles += simplified.length / 3;
    segments += edges.remap.length / 2;
  }

  await output.transform(quantize({ quantizePosition: 13 }));
  output
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const outputPath = `${OUTPUT_DIR}/${name}.glb`;
  await io.write(outputPath, output);
  const kilobytes = (path) => `${Math.round(statSync(path).size / 1024)}KB`;
  console.log(
    `${name}: ${sourceTriangles} -> ${triangles} tris, ${segments} edges, ${kilobytes(`${SOURCE_DIR}/${name}.glb`)} -> ${kilobytes(outputPath)}`,
  );
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "draco3d.decoder": await draco3d.createDecoderModule(),
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});
mkdirSync(OUTPUT_DIR, { recursive: true });
const requested = process.argv.slice(2);
const names =
  requested.length > 0
    ? requested
    : readdirSync(SOURCE_DIR)
        .filter((file) => file.endsWith(".glb") && !SKIPPED.has(file))
        .map((file) => file.slice(0, -4));
for (const name of names) await bake(io, name);
