import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Mọi tài nguyên đóng gói cục bộ, không CDN. Khi dev, /api chuyển tới máy chủ tiểu đoàn (cổng 3000).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:3000" } },
  },
  test: {
    environment: "jsdom",
  },
});
