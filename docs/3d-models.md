# 3D Models

Source models live in `models/`. The site loads baked copies from `public/models/`.

## Adding or updating a model

1. Put the source file at `models/NAME.glb`.
2. Run `bun run models NAME`, or `bun run models` to bake everything.
3. Commit both files.

Baking centers the model, removes bolts and other tiny parts, reduces triangles and precomputes the outline edges. If a
model looks too busy or too bare, adjust its entry in `OVERRIDES` in `scripts/bake-models.mjs`:

| Field       | Effect                                                                        |
| ----------- | ----------------------------------------------------------------------------- |
| `angle`     | Minimum crease angle in degrees that gets an outline. Lower means more lines. |
| `triangles` | Triangle budget                                                               |
| `minPart`   | Parts smaller than this fraction of the model are dropped                     |
| `error`     | How far simplification may move the surface                                   |

## The rover

`models/rover.glb` is baked into named parts using the link names from the URDF: the chassis, lid, mast, GPS masts,
antenna and front camera, a jointed arm, two rockers and six wheels. Both scenes drive these parts, so a new rover must
keep the link names.

The CAD export merges the chassis into one mesh. `chassisPart` in `scripts/bake-models.mjs` sorts its pieces by
position, so check those numbers when a new rover has its antenna, masts or camera somewhere else.

## About page scene

One rover drives one route while the page scrolls. Each subteam is a chapter in `src/components/scene/mission/shots.ts`.

Paths below are inside `src/components/scene/`.

| File                              | What it does                                                            |
| --------------------------------- | ----------------------------------------------------------------------- |
| `mission/shots.ts`                | Camera shot and driving distance for every chapter                      |
| `mission/missionWorld.ts`         | Rocks, targets, route, costmap, A\* path and search spiral              |
| `mission/MissionDriver.tsx`       | Turns scroll position into rover pose and camera                        |
| `mission/MissionStage.tsx`        | Puts the scene, labels and laptop together                              |
| `mission/StageGate.tsx`           | Loads the scene, or a button on slow connections                        |
| `mission/MissionLabels.tsx`       | Labels pinned to parts                                                  |
| `mission/rover/`                  | The rover and what it carries, one file per part                        |
| `mission/layers/`                 | Everything around the rover, one file per layer                         |
| `basestation/BaseStationGui.tsx`  | The Teleoperation screen, copied from the Delivery view of the real GUI |
| `basestation/BaseStationView.tsx` | The 3D view inside that screen, with its own camera                     |
| `basestation/roverPaint.ts`       | The rover's colors in that 3D view                                      |
| `shared/`                         | CAD outlines, terrain and suspension, also used by the homepage         |

### Moving the camera

Never place the camera by hand. Describe the subject and the camera backs off until it fits any screen:

```ts
chapter("robotic-arm", { focus: [0.5, 0.74, 0], size: 0.52, azimuth: -52, elevation: 9 }, SHOWCASE),
```

- `focus` is the subject in metres from the rover. X is forward, Y is up, Z is right.
- `size` is the radius around it that must stay on screen. Lower it to get closer.
- `azimuth` is the side to look from: 0 the nose, 90 the right side, -90 the left side with the sun behind.
- The last one or two numbers are how far along the route the rover is when the chapter comes in and when its title is
  centered. Each chapter must start where the previous one ended.

The scene runs slightly ahead of the text, so every animation finishes as its title reaches the middle of the screen.
`LEAD` in `shots.ts` sets how far ahead.

The camera passes through every shot on one smooth curve and is centered on it when the chapter is in the middle of the
screen. Give neighbouring chapters different azimuths, otherwise the camera appears to stop.

The drone scouts ahead of the parked rover along `SCOUT_PATH` in `missionWorld.ts` and marks `DRONE_FIND`. The
Teleoperation screen then lists that same spot as its "Drone drop" waypoint. While that screen is open the rover drives
on to `ASTRONAUT` by itself, and `DELIVERY` in `shots.ts` sets how far and how fast.

The Teleoperation screen sits in a ThinkPad drawn with CSS, in `LaptopDeck.tsx` and `baseStationGui.css`. It slides in
closed, the lid swings open, then the display turns on. Scrolling sets where it is heading and `SLIDE_SPEED` in
`BaseStationGui.tsx` sets how quickly it follows, so a fast scroll cannot make it pop.

### The circuit board

Embedded Hardware shows the 2025 science board from the `mrover-electrical` repository. To show another board, install
KiCad, which also reads Altium files, and run:

```bash
node scripts/pcb-to-glb.mjs path/to/board.PcbDoc models/science_board.glb
bun run models science_board
```

### Loading

The text works without the scene. The rover loads first, the other models follow once it is on screen, and visitors with
data saver or a 2G connection get a button instead. Keep `public/models` small, since phones download all of it.

### Replacing the placeholders

Power uses a generic cell pack built in `mission/props.ts`. To swap it for real CAD, bake the model, then in
`mission/rover/PowerPack.tsx` load it with `useCadScene("NAME")` the way `ScienceBoard.tsx` does.

Astrobiology shows this year's two tests, Griess and BCA, inside the science payload's two sample compartments. Their
front walls are cut away by `COMPARTMENT_FRONT` in `mission/rover/SciencePayload.tsx`. The vials are in
`mission/rover/soilTests.ts` and stand in for hardware that has no CAD yet. They sit on a circle around the payload's
funnel, at the stop angles from the base station GUI. Sample A reacts and sample B does not.

## Homepage scene

`src/components/scene/HeroScene.tsx` holds the rocks and camera. The terrain, suspension and outlines come from
`shared/`.

## Preparing source models

```bash
./scripts/process-model.sh input.glb models/output.glb
```

| Script                      | Usage                                                                        |
| --------------------------- | ---------------------------------------------------------------------------- |
| `scripts/strip-model.mjs`   | `node scripts/strip-model.mjs in.glb out.glb` strips textures and materials  |
| `scripts/draco-compress.sh` | `./scripts/draco-compress.sh file.glb` applies Draco compression only        |
| `scripts/stl_to_glb.py`     | `python scripts/stl_to_glb.py input.stl output.glb` converts STL to GLB      |
| `scripts/merge-urdf.mjs`    | `bun scripts/merge-urdf.mjs in.urdf out.glb` assembles a URDF into one model |
