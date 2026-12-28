# Subteams (About Page)

Subteams are configured in `src/data/subteams.ts` inside the `BRANCHES` array. Each branch has a name, an accent color
and a list of subteams.

## Adding a Subteam

Add an entry to the `subteams` array of the appropriate branch:

```ts
{
  id: "unique-id",
  name: "Display Name",
  desc: "Description shown on the about page.",
  docsUrl: "https://docs.mrover.org/...",
}
```

- `id` must be unique across all branches.
- `docsUrl` is optional.
- Every subteam also needs a chapter with the same `id` in `src/components/scene/mission/shots.ts`, in the same order.
  See [3d-models.md](3d-models.md).

## Branch Colors

The branch `accent` colors its heading, links and 3D models.

| Branch     | accent    |
| ---------- | --------- |
| Mechanical | `#FFCB05` |
| Science    | `#4CAF50` |
| Electrical | `#CE93D8` |
| Software   | `#90CAF9` |
