import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The game server. Start it from the repo root with `npm.cmd start`.
const backend = "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/rooms": backend,
      "/health": backend,
      "/images": backend,
      "/socket.io": { target: backend, ws: true },
    },
    // The client imports the shared contracts, which live outside client/.
    fs: { allow: [".", "../shared/contracts"] },
  },
  test: { environment: "jsdom", setupFiles: "./src/testing/setup.js" },
});
