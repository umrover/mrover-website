# Subteams

Edit `BRANCHES` in `src/data/subteams.ts`. A branch's `accent` colors its heading, links and 3D models.

```ts
{
  id: "unique-id",
  name: "Display Name",
  desc: "Description shown on the about page.",
  docsUrl: "https://docs.mrover.org/...", // optional
}
```

A new subteam also needs a chapter with the same `id`, in the same order, in `src/components/scene/mission/shots.ts`,
and its `id` in the `ChapterId` type there. See [3d-models.md](3d-models.md).
