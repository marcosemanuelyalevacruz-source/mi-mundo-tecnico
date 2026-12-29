/**
 * Configuración de Vite (servidor de desarrollo) y de Vitest (pruebas).
 *
 * En desarrollo, el navegador abre el frontend en el puerto 5173 y Vite reenvía
 * toda dirección que empiece con `/api` al servidor del paso 4. Para el
 * navegador todo viene del mismo origen, así que no hace falta CORS (el servidor
 * no lo envía a propósito).
 */
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Dirección donde escucha el servidor del backend. Debe coincidir con `PUERTO`
 * (3000 por defecto, ver `backend/src/servidor/arranque.ts`).
 */
const SERVIDOR_API = "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    // Solo esta computadora puede abrir el frontend (decisión 1): nunca la red.
    host: "127.0.0.1",
    port: 5173,
    // Si el puerto está ocupado, falla en vez de saltar a otro sin avisar.
    strictPort: true,
    proxy: {
      "/api": SERVIDOR_API,
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
