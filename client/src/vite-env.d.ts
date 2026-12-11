/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** URL del proyecto de Supabase (https://<project-ref>.supabase.co). */
  readonly VITE_SUPABASE_URL?: string;
  /** Publishable key de Supabase (sb_publishable_…). Pública: nunca una clave secreta. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
