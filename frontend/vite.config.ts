import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ["lucide-react"],
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: ["337b97c531aa.ngrok-free.app"],
    proxy: {
      "/api": {
        target: "http://server:3001",
        changeOrigin: true,
      },
      "/socket.io": {
        target: "http://server:3001", // Also proxy Socket.IO
        ws: true,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    cors: true,
  },
});
