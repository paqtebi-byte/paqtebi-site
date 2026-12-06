/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_SUPABASE_URL_NEW?: string;
  readonly VITE_SUPABASE_ANON_KEY_NEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
