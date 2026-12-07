import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getSupabaseEnv } from '../api/_supabaseEnv.js';

const rootUrl = new URL('../', import.meta.url);
const readSource = (path) => readFileSync(new URL(path, rootUrl), 'utf8');

const ENV_NAMES = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'VITE_SUPABASE_URL_NEW',
  'VITE_SUPABASE_ANON_KEY_NEW',
  'SUPABASE_SERVICE_ROLE_KEY_NEW',
];

const OLD_SET = {
  VITE_SUPABASE_URL: 'https://old.example',
  VITE_SUPABASE_ANON_KEY: 'old-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'old-service',
};
const NEW_SET = {
  VITE_SUPABASE_URL_NEW: 'https://new.example',
  VITE_SUPABASE_ANON_KEY_NEW: 'new-anon',
  SUPABASE_SERVICE_ROLE_KEY_NEW: 'new-service',
};
const OLD_RESULT = { url: 'https://old.example', anonKey: 'old-anon', serviceKey: 'old-service' };
const NEW_RESULT = { url: 'https://new.example', anonKey: 'new-anon', serviceKey: 'new-service' };

function withEnv(values, fn) {
  const saved = {};
  for (const name of ENV_NAMES) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  Object.assign(process.env, values);
  try {
    return fn();
  } finally {
    for (const name of ENV_NAMES) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
}

function assertSingleSet(result) {
  const values = [result.url, result.anonKey, result.serviceKey].filter(Boolean);
  const fromNew = values.filter((value) => value.includes('new'));
  assert.ok(
    fromNew.length === 0 || fromNew.length === values.length,
    'url and keys must all come from the same env set',
  );
}

test('server helper uses the full NEW set when all three NEW vars are set', () => {
  const result = withEnv({ ...OLD_SET, ...NEW_SET }, () => getSupabaseEnv());
  assert.deepEqual(result, NEW_RESULT);
  assertSingleSet(result);
});

test('server helper falls back to the whole OLD set when any NEW var is missing or blank', () => {
  for (const name of Object.keys(NEW_SET)) {
    for (const replacement of [undefined, '', '   ']) {
      const partialNew = { ...NEW_SET };
      if (replacement === undefined) delete partialNew[name];
      else partialNew[name] = replacement;

      const result = withEnv({ ...OLD_SET, ...partialNew }, () => getSupabaseEnv());
      assert.deepEqual(result, OLD_RESULT, `${name}=${JSON.stringify(replacement)} must select OLD set`);
      assertSingleSet(result);
    }
  }
});

test('server helper uses the OLD set when no NEW vars are set', () => {
  const result = withEnv({ ...OLD_SET }, () => getSupabaseEnv());
  assert.deepEqual(result, OLD_RESULT);
});

test('server helper reads process.env at call time', () => {
  withEnv({ ...OLD_SET }, () => {
    assert.equal(getSupabaseEnv().url, 'https://old.example');
    Object.assign(process.env, NEW_SET);
    assert.equal(getSupabaseEnv().url, 'https://new.example');
  });
});

test('old serviceKey || anonKey fallback is unchanged within the chosen set', () => {
  const oldNoService = withEnv(
    { VITE_SUPABASE_URL: 'https://old.example', VITE_SUPABASE_ANON_KEY: 'old-anon' },
    () => getSupabaseEnv(),
  );
  assert.equal(oldNoService.serviceKey, undefined);
  assert.equal(oldNoService.serviceKey || oldNoService.anonKey, 'old-anon');

  const newSet = withEnv({ ...OLD_SET, ...NEW_SET }, () => getSupabaseEnv());
  assert.equal(newSet.serviceKey || newSet.anonKey, 'new-service');
});

test('api routes read Supabase env only through the shared helper', () => {
  const routes = [
    'api/admin-auth.js',
    'api/analytics.js',
    'api/comments.js',
    'api/translate-slug.js',
    'api/article-meta.js',
    'api/article-image.js',
  ];
  for (const route of routes) {
    const source = readSource(route);
    assert.match(source, /getSupabaseEnv\(\)/, `${route} must use getSupabaseEnv`);
    assert.doesNotMatch(
      source,
      /process\.env\.(?:VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)/,
      `${route} must not read Supabase env directly`,
    );
  }
  assert.match(readSource('api/analytics.js'), /process\.env\.ADMIN_SESSION_SECRET \|\| serviceKey/);
});

test('browser config selects the NEW pair all-or-nothing and derives USE_LOCAL_STORAGE from it', () => {
  const source = readSource('config/database.ts');
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_URL_NEW/);
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_ANON_KEY_NEW/);
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_URL\b(?!_NEW)/);
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_ANON_KEY\b(?!_NEW)/);
  assert.match(source, /USE_NEW_SUPABASE\s*=\s*NEW_SUPABASE_URL !== "" && NEW_SUPABASE_ANON_KEY !== ""/);
  assert.match(source, /SUPABASE_URL:\s*SELECTED_SUPABASE_URL/);
  assert.match(source, /SUPABASE_ANON_KEY:\s*SELECTED_SUPABASE_ANON_KEY/);
  assert.match(source, /USE_LOCAL_STORAGE:\s*!SELECTED_SUPABASE_URL \|\| !SELECTED_SUPABASE_ANON_KEY/);

  const envTypes = readSource('vite-env.d.ts');
  assert.match(envTypes, /readonly VITE_SUPABASE_URL_NEW\?: string;/);
  assert.match(envTypes, /readonly VITE_SUPABASE_ANON_KEY_NEW\?: string;/);
});

test('vercel.json CSP allows the self-hosted backend and keeps Supabase Cloud', () => {
  const config = JSON.parse(readSource('vercel.json'));
  const csp = config.headers
    .flatMap((entry) => entry.headers || [])
    .find((header) => header.key === 'Content-Security-Policy');
  assert.ok(csp, 'Content-Security-Policy header must exist');
  const connectSrc = csp.value
    .split(';')
    .map((directive) => directive.trim())
    .find((directive) => directive.startsWith('connect-src'))
    .split(/\s+/);
  for (const source of ['https://api.paqtebi.ge', 'wss://api.paqtebi.ge', 'https://*.supabase.co', 'wss://*.supabase.co']) {
    assert.ok(connectSrc.includes(source), `connect-src must include ${source}`);
  }
});
