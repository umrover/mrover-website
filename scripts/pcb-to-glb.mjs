#!/usr/bin/env node
// Turns an Altium or KiCad board into a source model: parts from kicad-cli plus top traces and silkscreen as lines.
// Usage: node scripts/pcb-to-glb.mjs board.PcbDoc models/NAME.glb

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getBounds, NodeIO, Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const [boardPath, outputPath] = process.argv.slice(2);
if (!boardPath || !outputPath) {
  console.error("Usage: node scripts/pcb-to-glb.mjs board.PcbDoc models/NAME.glb");
  process.exit(1);
}

function parseExpression(text) {
  const root = [];
  const stack = [root];
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[()]|[^\s()]+/g)) {
    if (token === "(") {
      const list = [];
      stack.at(-1).push(list);
      stack.push(list);
    } else if (token === ")") stack.pop();
    else stack.at(-1).push(token.replace(/^"|"$/g, ""));
  }
  return root[0];
}

const all = (list, name) => list.filter((item) => Array.isArray(item) && item[0] === name);
const point = (list, name) => all(list, name)[0]?.slice(1).map(Number);

const workspace = mkdtempSync(join(tmpdir(), "pcb-"));
const imported = join(workspace, "board.kicad_pcb");
if (/\.pcbdoc$/i.test(boardPath)) {
  execFileSync("kicad-cli", ["pcb", "import", "--format", "altium", "-o", imported, boardPath]);
} else copyFileSync(boardPath, imported);
const board = parseExpression(readFileSync(imported, "utf8"));
const exported = join(workspace, "board.glb");
execFileSync("kicad-cli", ["pcb", "export", "glb", "--subst-models", "--no-dnp", "-o", exported, imported]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const document = await io.read(exported);
rmSync(workspace, { recursive: true });

const buffer = document.getRoot().listBuffers()[0];
const scene = document.getRoot().listScenes()[0];
const accessor = (array, type) => document.createAccessor().setBuffer(buffer).setArray(array).setType(type);
const add = (name, primitive) =>
  scene.addChild(document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)));

const boardNode = document
  .getRoot()
  .listNodes()
  .find((node) => node.getMesh()?.getName().endsWith("_PCB"));
if (!boardNode) throw new Error("The export has no board body");
// Clear of the surface, so the lines are not swallowed by it.
const top = getBounds(boardNode).max[1] + 0.0002;

const traces = [];
for (const segment of ["segment", "arc", "gr_line"].flatMap((name) => all(board, name))) {
  if (!["F.Cu", "F.SilkS"].includes(all(segment, "layer")[0]?.[1])) continue;
  const corners = ["start", "mid", "end"].map((name) => point(segment, name)).filter(Boolean);
  for (let i = 1; i < corners.length; i++) {
    for (const [x, y] of [corners[i - 1], corners[i]]) traces.push(x / 1000, top, y / 1000);
  }
}
add(
  "traces",
  document
    .createPrimitive()
    .setMode(Primitive.Mode.LINES)
    .setAttribute("POSITION", accessor(new Float32Array(traces), "VEC3")),
);

await io.write(outputPath, document);
console.log(`${traces.length / 6} line segments`);
