/// <reference types="vitest" />
import { defineConfig } from "vite";

// base relatif : fonctionne sur GitHub Pages (/facture-check/) comme en local.
export default defineConfig({
  base: "./",
  build: { chunkSizeWarningLimit: 700 }, // les 981 règles officielles sont embarquées
  test: { environment: "jsdom", testTimeout: 60000 },
});
