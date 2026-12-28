# 3D Models

## Adding or updating a model

1. Put the source file at `models/NAME.glb`.
2. Run `bun run models NAME`, which writes the version the site loads to `public/models/`.
3. Commit both files.

If a model looks too busy or too bare, adjust its entry in `OVERRIDES` in `scripts/bake-models.mjs`.

- **Rover:** a new `rover.glb` must keep the URDF link names. If its antenna, masts or camera moved, update
  `chassisPart` in the same script.
- **Circuit board:** with KiCad installed, run `node scripts/pcb-to-glb.mjs board.PcbDoc models/science_board.glb`, then
  bake it.
- **Other formats:** `scripts/merge-urdf.mjs` converts a URDF, `scripts/stl_to_glb.py` converts an STL, and
  `scripts/process-model.sh` shrinks a large GLB.

## Scenes

The homepage scene is `src/components/scene/HeroScene.tsx`. The About page scene is in `src/components/scene/mission/`:

| File                                | What it does                            |
| ----------------------------------- | --------------------------------------- |
| `shots.ts`                          | Camera shot and timing for each subteam |
| `missionWorld.ts`                   | Rocks, objects and the rover's route    |
| `rover/`                            | The rover and what it carries           |
| `layers/`                           | Everything around the rover             |
| `../basestation/BaseStationGui.tsx` | The Teleoperation laptop screen         |

## Camera shots

```ts
chapter("robotic-arm", { focus: [0.5, 0.74, 0], size: 0.52, azimuth: -52, elevation: 9 }, SHOWCASE),
```

- `focus`: the subject, in metres from the rover. X is forward, Y is up, Z is right.
- `size`: the radius around it that must stay on screen.
- `azimuth`: the side to look from. 0 is the nose, 90 the right side.
- Last numbers: how far along the route the rover starts and ends. Start where the previous chapter ended.

`--hold` in `src/pages/about.astro` sets how long each title stays in place.

## Placeholders

These still need real CAD: the battery in `rover/PowerPack.tsx` and the test vials in `rover/soilTests.ts`.
