import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import compress from "astro-compress";

export default defineConfig({
  site: "https://mrover.org",
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  integrations: [react(), sitemap(), compress({ CSS: false })],
  vite: {
    plugins: [tailwindcss()],
  },
});
