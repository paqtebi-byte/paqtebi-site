const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase credentials. Set SUPABASE_URL and SUPABASE_ANON_KEY before running this script.'
  );
}

let parsedUrl;
try {
  parsedUrl = new URL(supabaseUrl);
} catch {
  throw new Error('SUPABASE_URL must be a valid HTTPS URL.');
}

const SELF_HOSTED_SUPABASE_HOSTNAME = 'api.paqtebi.ge';
const isAllowedHost =
  parsedUrl.hostname.endsWith('.supabase.co') || parsedUrl.hostname === SELF_HOSTED_SUPABASE_HOSTNAME;

if (parsedUrl.protocol !== 'https:' || !isAllowedHost) {
  throw new Error('SUPABASE_URL must point to an HTTPS supabase.co project URL or https://api.paqtebi.ge.');
}

module.exports = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
