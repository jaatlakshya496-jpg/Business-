import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApplications, persistApplication } from '../supabase-store.ts';

test('application records persist to and reload from the configured Supabase store', async () => {
  const previousFetch = globalThis.fetch;
  const previousEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
  };
  const savedApplication = { id: 'APP-123', email: 'customer@example.com', status: 'pending' };
  let persistedBody: { id: string; data: typeof savedApplication } | null = null;

  process.env.NODE_ENV = 'test';
  process.env.SUPABASE_URL = 'https://supabase.example';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'private-documents';
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.match(url, /\/rest\/v1\/business_applications/);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-service-role-key');
    if (init?.method === 'POST') {
      persistedBody = JSON.parse(String(init.body));
      return new Response(null, { status: 201 });
    }
    assert.equal(init?.method, undefined);
    assert.ok(persistedBody);
    return new Response(JSON.stringify([persistedBody]), { status: 200 });
  };

  try {
    await persistApplication(savedApplication);
    const restored = await loadApplications();
    assert.deepEqual(restored, [savedApplication]);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
