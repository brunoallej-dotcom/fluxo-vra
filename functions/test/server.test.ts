import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBrformsServer, serverDependencies } from '../src/server.js';
import { db, seedOwners } from './firestore.fixture.js';

const sample = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url), 'utf8'));
const body = JSON.stringify(sample);
const token = randomBytes(32).toString('base64url');
const path = '/brforms?token=' + token;
let base: string;
let service: ReturnType<typeof createBrformsServer>;
let deps: ReturnType<typeof serverDependencies>;

beforeEach(async () => {
  vi.stubEnv('BRFORMS_TOKEN_CURRENT', token);
  vi.stubEnv('BRFORMS_TOKEN_NEXT', '');
  vi.stubEnv('ALLOWED_FORM_IDS', sample.form.id);
  vi.stubEnv('LEAD_OWNERS', 'OwnerA,OwnerB');
  vi.stubEnv('FIELD_MAP', '');
  vi.stubEnv('QUALIFY_RULES', '');
  vi.stubEnv('ALERT_RECIPIENTS', '');
  vi.stubEnv('CONTACT_HMAC_KEY', randomBytes(32).toString('base64url'));
  deps = serverDependencies(() => db);
  service = createBrformsServer(deps);
  service.server.listen(0, '127.0.0.1');
  await once(service.server, 'listening');
  const address = service.server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP listener');
  base = 'http://127.0.0.1:' + address.port;
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await service.close();
});

async function check(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(await response.text()).toBe('');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('strict-transport-security')).toBe('max-age=63072000');
  expect(response.headers.get('content-security-policy')).toBe("default-src 'none'; frame-ancestors 'none'");
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.get('x-frame-options')).toBe('DENY');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
}

it('returns an empty 404 for other routes, methods and missing, wrong or repeated tokens', async () => {
  const ingest = vi.spyOn(deps, 'ingest');
  await check(await fetch(base + path), 404);
  for (const url of ['/other', '/brforms/', '/brforms', '/brforms?token=wrong', path + '&token=extra']) {
    await check(await fetch(base + url, { method: 'POST', body }), 404);
  }
  expect(ingest).not.toHaveBeenCalled();
});

it('rejects a chunked upload at byte 16385 without waiting for EOF or calling ingest', async () => {
  const ingest = vi.spyOn(deps, 'ingest');
  const upload = request(base + path, { method: 'POST' });
  try {
    const response = once(upload, 'response');
    upload.write('é'.repeat(8192));
    upload.write('x');
    const [res] = await response;
    expect(res.statusCode).toBe(413);
    expect(res.headers.connection).toBe('close');
    let content = '';
    for await (const chunk of res) content += chunk;
    expect(content).toBe('');
    expect(ingest).not.toHaveBeenCalled();
  } finally {
    upload.destroy();
  }
});

it('persists once at the exact limit, preserves CRM edits and logs only safe JSON fields', async () => {
  await seedOwners();
  const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const padded = body + ' '.repeat(16 * 1024 - Buffer.byteLength(body));
  await check(await fetch(base + path, { method: 'POST', body: padded }), 204);
  const leads = db.collection('fluxo_leads');
  const doc = leads.doc('brf_' + sample.submission.id);
  expect((await doc.get()).get('assignedTo')).toBe('OwnerA');
  await doc.update({ status: 'contacted' });
  await check(await fetch(base + path, { method: 'POST', body }), 204);
  await check(await fetch(base + '/brforms?token=invalid-token', { method: 'POST', body }), 404);
  expect((await leads.get()).size).toBe(1);
  expect((await doc.get()).get('status')).toBe('contacted');
  const lines = output.mock.calls.map(([line]) => String(line));
  expect(lines.every(line => /^[^\n]+\n$/.test(line))).toBe(true);
  const ids = { formId: sample.form.id, leadId: doc.id, tokenSlot: 'current' };
  expect(lines.map(line => JSON.parse(line))).toEqual([
    { ...ids, result: 'created', mode: 'all', recipients: 0, okCount: 0, code: 'no_recipients' },
    { ...ids, result: 'duplicate' },
    { result: 'rejected:token' },
  ]);
});

it('rejects the ninth request, then drains all eight in-flight submissions on close', async () => {
  const full = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let count = 0;
  vi.spyOn(deps, 'ingest').mockImplementation(async () => {
    if (++count === 8) full.resolve();
    await release.promise;
  });
  const post = () => fetch(base + path, { method: 'POST', body });
  const pending = Array.from({ length: 8 }, post);
  try {
    await full.promise;
    await check(await post(), 503);
    expect(count).toBe(8);
    const closing = service.close();
    expect(service.server.listening).toBe(false);
    release.resolve();
    await closing;
    for (const response of await Promise.all(pending)) await check(response, 204);
  } finally {
    release.resolve();
  }
});
