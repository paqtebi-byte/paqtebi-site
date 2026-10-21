import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createClient } from '@supabase/supabase-js';
import { createAnalyticsCache, MAX_ANALYTICS_ARTICLE_IDS } from '../utils/analyticsCache.js';

function createService({ rows = [], fetch, local = false } = {}) {
  const client = local ? null : createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  const modules = {
    '../config/database': { DATABASE_CONFIG: { USE_LOCAL_STORAGE: local, TABLES: { ARTICLES: 'articles' } } },
    './supabaseClient': { default: () => client },
    '../utils/fetchWithTimeout': { fetchWithTimeout: fetch },
    '../utils/safeStorage': { isRecord: () => true, readLocalStorageJson: () => rows },
    '../utils/analyticsCache.js': { createAnalyticsCache, MAX_ANALYTICS_ARTICLE_IDS },
  };
  const source = readFileSync(new URL('../services/remoteApiService.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled.outputText)((name) => {
    assert.ok(modules[name], `Unexpected runtime import: ${name}`);
    return modules[name];
  }, module, module.exports);
  return module.exports.default;
}

test('older active articles beyond the former 100-row limit remain reachable and searchable', async () => {
  const rows = Array.from({ length: 264 }, (_, i) => ({
    id: String(i), title: i === 263 ? 'პრეზიდენტ სააკაშვილის სახელი' : `News ${i}`,
    category: i === 263 ? 'სვეტები' : 'საქართველო', contentType: 'article',
  }));
  rows.push({ id: 'archived', title: 'პრეზიდენტ სააკაშვილის სახელი', category: 'სვეტები', contentType: 'article', is_archived: true });
  const service = createService({ local: true, rows });
  const visited = [];
  for (let page = 1; page <= 14; page++) {
    const result = await service.fetchAdminArticles({ page, pageSize: 20, contentType: 'article' });
    assert.equal(result.count, 264);
    visited.push(...result.data.map(row => row.id));
  }
  assert.equal(new Set(visited).size, 264);
  assert.equal(visited.at(-1), '263');
  const result = await service.fetchAdminArticles({ page: 1, pageSize: 20, contentType: 'article', search: 'სააკაშვილის' });
  assert.deepEqual(result.data.map(row => row.id), ['263']);
  assert.equal(result.count, 1);
});

test('remote pagination filters before slicing and returns exact totals with stable ordering', async () => {
  let requestUrl;
  let requestHeaders;
  const service = createService({ fetch: async (url, init) => {
    requestUrl = new URL(url);
    requestHeaders = new Headers(init.headers);
    return new Response(JSON.stringify([{ id: 'old', title: 'Old column', content_type: 'article' }]), {
      headers: { 'content-type': 'application/json', 'content-range': '260-263/264' },
    });
  } });
  const result = await service.fetchAdminArticles({ page: 14, pageSize: 20, contentType: 'article' });
  assert.equal(requestUrl.searchParams.get('offset'), '260');
  assert.equal(requestUrl.searchParams.get('limit'), '20');
  assert.equal(requestUrl.searchParams.get('is_archived'), 'eq.false');
  assert.equal(requestUrl.searchParams.get('or'), '(content_type.eq.article,content_type.is.null)');
  assert.equal(requestUrl.searchParams.get('order'), 'created_at.desc,id.desc');
  assert.match(requestHeaders.get('prefer'), /count=exact/);
  assert.equal(result.count, 264);
  assert.equal(result.data[0].contentType, 'article');
});

test('media category and search are sent to the database, including quoted punctuation', async () => {
  let requestUrl;
  const service = createService({ fetch: async (url) => {
    requestUrl = new URL(url);
    return new Response('[]', { headers: { 'content-type': 'application/json', 'content-range': '*/0' } });
  } });
  await service.fetchAdminArticles({ page: 1, pageSize: 20, contentType: 'video', category: 'პოდკასტები', search: 'Name, ("test")' });
  assert.equal(requestUrl.searchParams.get('content_type'), 'eq.video');
  assert.equal(requestUrl.searchParams.get('category'), 'eq.პოდკასტები');
  assert.equal(requestUrl.searchParams.get('or'), '(title.ilike."%Name, (\\"test\\")%",category.ilike."%Name, (\\"test\\")%")');
});

test('database failures propagate instead of appearing as an empty successful page', async () => {
  const service = createService({ fetch: async () => new Response(JSON.stringify({ message: 'Unavailable' }), { status: 503 }) });
  await assert.rejects(service.fetchAdminArticles({ page: 1, pageSize: 20, contentType: 'article' }), /Unavailable/);
});
