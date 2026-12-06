// Supabase env selection for the /api routes (all-or-nothing):
// - If VITE_SUPABASE_URL_NEW, VITE_SUPABASE_ANON_KEY_NEW and SUPABASE_SERVICE_ROLE_KEY_NEW
//   are ALL non-empty (after trim), the self-hosted backend (NEW set) is used.
// - Otherwise the OLD set (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY,
//   SUPABASE_SERVICE_ROLE_KEY) is used exactly as before. Old and new values are never mixed.
// Removing the *_NEW vars (or reverting this commit) = back to Supabase Cloud.
// process.env is read at call time so tests can change it.

function nonEmpty(value) {
  return typeof value === "string" && value.trim() !== "";
}

export function getSupabaseEnv() {
  const env = process.env;
  const newUrl = env.VITE_SUPABASE_URL_NEW;
  const newAnonKey = env.VITE_SUPABASE_ANON_KEY_NEW;
  const newServiceKey = env.SUPABASE_SERVICE_ROLE_KEY_NEW;

  if (nonEmpty(newUrl) && nonEmpty(newAnonKey) && nonEmpty(newServiceKey)) {
    return {
      url: newUrl.trim(),
      anonKey: newAnonKey.trim(),
      serviceKey: newServiceKey.trim(),
    };
  }

  return {
    url: env.VITE_SUPABASE_URL,
    anonKey: env.VITE_SUPABASE_ANON_KEY,
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
