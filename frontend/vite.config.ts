import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Mọi tài nguyên đóng gói cục bộ, không CDN. Khi dev, /api chuyển tới máy chủ tiểu đoàn (cổng 3000).
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "logo-mta.png", "mta-campus.jpg"],
      manifest: {
        name: "Học viện KTQS · Bàn chấm Điều lệnh cấp Tiểu đoàn",
        short_name: "MTA Điều lệnh",
        description: "Chấm điểm điều lệnh đội ngũ ngoại tuyến tại thao trường (PWA + IndexedDB)",
        lang: "vi",
        start_url: "/ban-cham",
        scope: "/",
        display: "standalone",
        background_color: "#f3f5f4",
        theme_color: "#0B432B",
        icons: [
          {
            src: "/logo-mta.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,jpg,ico,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:3000" } },
  },
  preview: {
    port: 4173,
    proxy: { "/api": { target: "http://localhost:3000" } },
  },
  test: {
    environment: "jsdom",
  },
});
