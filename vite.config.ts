import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "path";

export default defineConfig({
  // GitHub Pages sert le site sous /moziceprojet-ssa/, tandis que Capacitor charge
  // l’application depuis la racine locale de la WebView. Un chemin absolu
  // /moziceprojet-ssa/ laisse donc l’APK sur l’écran HTML « Chargement… » (404 sur le
  // bundle JavaScript). Le build Android passe VITE_TARGET=android.
  base: process.env.VITE_TARGET === "android" ? "/" : "/moziceprojet-ssa/",
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        icon: true,
        exportType: "named",
        namedExport: "ReactComponent",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
  },
});
