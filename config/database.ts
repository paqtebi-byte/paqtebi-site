/** Shared browser-side Supabase configuration. */

// Env selection (all-or-nothing): if BOTH VITE_SUPABASE_URL_NEW and VITE_SUPABASE_ANON_KEY_NEW
// are non-empty (after trim), the self-hosted backend is used; otherwise the old pair
// (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) exactly as before. Never mixed.
// Removing the *_NEW vars (or reverting this commit) = back to Supabase Cloud.
// Static import.meta.env references are kept on purpose: Vite replaces them at build time.
const NEW_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL_NEW || "").trim();
const NEW_SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY_NEW || "").trim();
const USE_NEW_SUPABASE = NEW_SUPABASE_URL !== "" && NEW_SUPABASE_ANON_KEY !== "";

const SELECTED_SUPABASE_URL = USE_NEW_SUPABASE
  ? NEW_SUPABASE_URL
  : import.meta.env.VITE_SUPABASE_URL || "";
const SELECTED_SUPABASE_ANON_KEY = USE_NEW_SUPABASE
  ? NEW_SUPABASE_ANON_KEY
  : import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const DATABASE_CONFIG = {
  SUPABASE_URL: SELECTED_SUPABASE_URL,
  SUPABASE_ANON_KEY: SELECTED_SUPABASE_ANON_KEY,

  // Local storage is a development fallback only when the chosen public Supabase values are absent.
  USE_LOCAL_STORAGE: !SELECTED_SUPABASE_URL || !SELECTED_SUPABASE_ANON_KEY,

  TABLES: {
    ARTICLES: "articles",
    COMMENTS: "comments",
    BREAKING_NEWS: "breaking_news",
    USERS: "users",
    AD_PLACEMENTS: "ad_placements",
    AD_INQUIRIES: "ad_inquiries",
  },
};

export default DATABASE_CONFIG;
