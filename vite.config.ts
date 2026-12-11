import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BASE_PATH } from './client/src/config/app.ts';
import { createPwaOptions } from './client/src/config/pwa.ts';

// Base path de GitHub Pages (/testPWA/). Se puede sobrescribir con VITE_BASE=/ para servir en la raíz.
const base = process.env.VITE_BASE ?? DEFAULT_BASE_PATH;

// El código fuente vive en client/ para que el build publicado en la raíz del repo no lo pise.
const root = fileURLToPath(new URL('./client', import.meta.url));
const outDir = fileURLToPath(new URL('./dist', import.meta.url));

export default defineConfig({
  root,
  base,
  plugins: [react(), tailwindcss(), VitePWA(createPwaOptions(base))],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2022',
    // three.js es grande por naturaleza; se separa en su propio chunk para cachearlo entre despliegues.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/](three|@react-three)[\\/]/ }],
        },
      },
    },
  },
});
