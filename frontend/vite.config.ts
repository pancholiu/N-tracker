import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The browser calls the API through Vite's dev server at /api/..., so there is
// no CORS to configure and the app works from any host that can reach Vite.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
