import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BASE_PATH } from './client/src/config/app.ts';
import { createPwaOptions } from './client/src/config/pwa.ts';
import { validateSupabaseConfig } from './client/src/services/supabase/keys.ts';

// Base path de GitHub Pages (/testPWA/). Se puede sobrescribir con VITE_BASE=/ para servir en la raíz.
const base = process.env.VITE_BASE ?? DEFAULT_BASE_PATH;

// El código fuente vive en client/ para que el build publicado en la raíz del repo no lo pise.
const root = fileURLToPath(new URL('./client', import.meta.url));
const outDir = fileURLToPath(new URL('./dist', import.meta.url));
// Los .env (.env.local, .env.example) viven en la raíz del repo, no en client/.
const envDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    // Las variables se incrustan en el bundle al compilar: avisa si el build sale sin Supabase y
    // aborta si alguien ha puesto una clave secreta (el sitio publicado es público).
    const env = loadEnv(mode, envDir, 'VITE_');
    const supabase = validateSupabaseConfig(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
    );
    if (!supabase.ok && supabase.reason === 'forbidden-key') throw new Error(supabase.message);
    if (!supabase.ok)
      console.warn(`
⚠ Supabase: ${supabase.message}
`);
  }

  return {
    root,
    envDir,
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
  };
});
