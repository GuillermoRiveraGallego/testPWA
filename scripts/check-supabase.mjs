// Comprueba la conexión con Supabase usando la misma configuración que la app (.env.local).
// Uso: pnpm supabase:check
//
// 1. Valida que la URL y la clave son correctas y que la clave es PÚBLICA.
// 2. Auth: GET /auth/v1/health.
// 3. API REST (PostgREST) con @supabase/supabase-js: consulta una tabla inexistente. Si la clave
//    es válida, Supabase responde "tabla no encontrada" (PGRST205); si no, 401.
import { createClient } from '@supabase/supabase-js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { validateSupabaseConfig } from '../client/src/services/supabase/keys.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = loadEnv('production', root, 'VITE_');
const result = validateSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY);

if (!result.ok) {
  console.error(`✗ Configuración: ${result.message}`);
  process.exit(1);
}
const { url, publishableKey } = result.config;
console.log(`✓ Configuración válida (${url}, clave ${publishableKey.slice(0, 18)}…)`);

let failed = false;

const health = await fetch(`${url}/auth/v1/health`, { headers: { apikey: publishableKey } });
if (health.ok) console.log(`✓ Auth responde (${health.status})`);
else {
  failed = true;
  console.error(`✗ Auth respondió ${health.status}: ${await health.text()}`);
}

const supabase = createClient(url, publishableKey, { auth: { persistSession: false } });
const { error, status } = await supabase.from('__connection_check__').select('*').limit(1);
if (error?.code === 'PGRST205' || error?.code === '42P01') {
  console.log(
    `✓ API REST responde y acepta la clave (${status}: la tabla de prueba no existe, como se espera)`,
  );
} else if (!error) {
  console.log(`✓ API REST responde (${status})`);
} else {
  failed = true;
  console.error(`✗ API REST: ${status} ${error.code ?? ''} ${error.message}`);
}

process.exit(failed ? 1 : 0);
