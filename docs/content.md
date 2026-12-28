# Content

| Change     | Where                                                                               |
| ---------- | ----------------------------------------------------------------------------------- |
| Donors     | `src/data/donors.json`                                                              |
| Leadership | `src/pages/contact.astro`                                                           |
| Pages      | `src/pages/`, where `name.astro` becomes `/name`                                    |
| Navigation | `src/components/Header.astro`                                                       |
| Footer     | `src/components/Footer.astro`                                                       |
| Metadata   | `src/layouts/BaseLayout.astro` for defaults, the top of each page for its own title |
| Images     | `public/images/photo.jpg`, used as `/images/photo.jpg`                              |

## Adding a rover

1. Put the photos in `src/assets/roverImages/YEAR/`. The build resizes them.
2. Add an entry to the top of `src/data/roverInfo.json`. The first entry is the large featured rover.

```json
{
  "year": "2025",
  "name": "Rover Name",
  "result": "5th at URC",
  "image_path": "roverImages/2025/main.jpg",
  "desc": ["First paragraph.", "Second paragraph."],
  "slideshow": ["roverImages/2025/img1.jpg", "roverImages/2025/img2.jpg"]
}
```

`result` is optional.
