import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // The port is part of the redirect address registered with Microsoft, so
  // fail rather than silently moving to another one.
  server: { port: 5173, strictPort: true },
});
