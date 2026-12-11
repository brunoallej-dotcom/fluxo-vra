import { readFileSync } from 'node:fs';
import { Timestamp } from 'firebase-admin/firestore';
import { expect, it, vi } from 'vitest';
import { handleBrforms } from '../src/handler.js';
import { alertBuckets, ingestLead, type IngestConfig } from '../src/ingest.js';
import { defaultFieldMap, defaultQualifyRules } from '../src/lead.js';
import { parsePayload } from '../src/payload.js';
import { db, seedOwners } from './firestore.fixture.js';

const sample = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url), 'utf8'));
const weak = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample-weak.json', import.meta.url), 'utf8'));
const leads = db.collection('fluxo_leads');
const tracking = db.collection('fluxo_lead_tracking');
const meta = db.collection('fluxo_lead_meta');
const dayMs = 86_400_000;
const token = 'synthetic-ingest-test-token'.padEnd(43, 'x');
const config: IngestConfig = {
  fields: defaultFieldMap,
  qualification: defaultQualifyRules,
  owners: ['OwnerD', 'OwnerB', 'OwnerA', 'OwnerC', 'Staff'],
  storeFbclid: false,
  alerts: {
    allMaxPerDay: 10,
    maxPerHour: 20,
    recipients: new Map([['OwnerB', '55' + '11' + '90000' + '0001']]),
  },
};

function rawBody(id: string, fixture = sample, extra = {}) {
  return Buffer.from(JSON.stringify({ ...fixture, submission: { ...fixture.submission, id, ...extra } }));
}

function parsed(id: string, fixture = sample, extra = {}) {
  const payload = parsePayload(rawBody(id, fixture, extra));
  if (!payload) throw new Error('Invalid fixture');
  return payload;
}

async function submit(id: string, fixture = sample, extra = {}) {
  return handleBrforms({ method: 'POST', path: '/brformsWebhook', query: { token }, rawBody: rawBody(id, fixture, extra) }, {
    currentToken: () => token,
    nextToken: () => '',
    allowedFormIds: () => [sample.form.id],
    ingest: async payload => { await ingestLead(db, payload, config); },
    onReject: vi.fn(),
    onFailure: vi.fn(),
  });
}

it('LF07 writes the complete document with a server timestamp and retention', async () => {
  await seedOwners();
  expect(await submit('valid')).toBe(204);
  const lead = (await leads.doc('brf_valid').get()).data();
  expect(lead).toMatchObject({
    schemaVersion: 1, source: 'brforms', formId: sample.form.id, formTitle: sample.form.title,
    submissionId: 'valid', submittedAt: expect.any(Timestamp), submittedAtRaw: sample.submission.created_at,
    receivedAt: expect.any(Timestamp), events: ['lead'], formQualified: true, revenueRange: expect.any(String),
    contact: { name: expect.any(String), email: null, phoneRaw: expect.any(String), phoneE164: expect.any(String) },
    answers: expect.any(Array), mappingOk: false,
    attribution: {
      utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null, utmTerm: null,
      campaignId: null, adsetId: null, adId: null, landingPath: '/exemplo/diagnostico', country: 'BR',
    },
    assignedTo: 'OwnerB', status: 'new', statusNote: '', statusUpdatedBy: null, statusUpdatedAt: null,
    notify: { mode: 'all', recipients: 1, okCount: 0, errorCodes: [], at: expect.any(Timestamp) },
    retainUntil: expect.any(Timestamp),
  });
  expect(Math.abs(lead?.retainUntil.toMillis() - lead?.receivedAt.toMillis() - 365 * dayMs)).toBeLessThan(10_000);
});

it('LF08 concurrent duplicates reserve once and preserve subsequent CRM edits', async () => {
  await seedOwners();
  const results = await Promise.all([
    ingestLead(db, parsed('same'), config),
    ingestLead(db, parsed('same'), config),
  ]);
  expect(results.map(result => result.kind).sort()).toEqual(['created', 'duplicate']);
  await leads.doc('brf_same').update({ status: 'contacted', statusNote: 'Fixture note' });
  expect(await submit('same')).toBe(204);
  expect((await leads.get()).size).toBe(1);
  expect((await leads.doc('brf_same').get()).data()).toMatchObject({ status: 'contacted', statusNote: 'Fixture note' });
  expect((await meta.doc('rotation').get()).get('qualifiedNext')).toBe(1);
});

it('LF09 rotates active CEOs in configured order, with independent tracks', async () => {
  await seedOwners();
  for (const [id, fixture, owner] of [
    ['q1', sample, 'OwnerB'], ['n1', weak, 'OwnerB'], ['q2', sample, 'OwnerA'],
    ['q3', sample, 'OwnerC'], ['q4', sample, 'OwnerB'], ['n2', weak, 'OwnerA'],
  ] as const) {
    expect(await submit(id, fixture)).toBe(204);
    expect((await leads.doc('brf_' + id).get()).get('assignedTo')).toBe(owner);
  }
  await db.collection('fluxo_users').doc('OwnerA').update({ active: false });
  expect(await submit('q5')).toBe(204);
  expect((await leads.doc('brf_q5').get()).get('assignedTo')).toBe('OwnerB');
  expect((await leads.doc('brf_q2').get()).get('assignedTo')).toBe('OwnerA');
});

it('LF17 ignores extra fields and retains only safe campaign attribution', async () => {
  await seedOwners();
  expect(await submit('extra', { ...sample, status: 'converted', assignedTo: 'Other' }, {
    status: 'converted', assignedTo: 'Other', unknown: 'discard',
    landing_url: 'https://example.invalid/nested?a=discard&campaign_id=123&adset_id=abc&ad_id=' + '9'.repeat(33) + '#fragment',
    referrer: 'https://example.invalid/referrer', gclid: 'discard',
  })).toBe(204);
  const lead = (await leads.doc('brf_extra').get()).data();
  expect(lead).toMatchObject({
    status: 'new', assignedTo: 'OwnerB',
    attribution: { campaignId: '123', adsetId: null, adId: null, landingPath: '/nested' },
  });
  for (const key of ['unknown', 'gclid', 'referrer', 'landing_url', 'submission']) {
    expect(lead).not.toHaveProperty(key);
    expect(lead?.attribution).not.toHaveProperty(key);
  }
});

it('LF18 tracks fbclid only with the feature enabled and sets the 90-day TTL', async () => {
  await seedOwners();
  const fbclid = 'synthetic-click-id';
  await ingestLead(db, parsed('disabled', sample, { fbclid }), config);
  expect((await tracking.doc('brf_disabled').get()).exists).toBe(false);
  await ingestLead(db, parsed('enabled', sample, { fbclid }), { ...config, storeFbclid: true });
  const lead = (await leads.doc('brf_enabled').get()).data();
  const details = (await tracking.doc('brf_enabled').get()).data();
  expect(lead).not.toHaveProperty('fbclid');
  expect(details).toMatchObject({ fbclid, fbc: 'fb.1.' + lead?.submittedAt.toMillis() + '.' + fbclid });
  expect(Math.abs(details?.expireAt.toMillis() - lead?.receivedAt.toMillis() - 90 * dayMs)).toBeLessThan(10_000);
});

it('LF22 saves without an assignee when there is no eligible owner', async () => {
  expect(await submit('unassigned')).toBe(204);
  expect((await leads.doc('brf_unassigned').get()).data()).toMatchObject({
    assignedTo: null, notify: { status: 'no_recipients', recipients: 0 },
  });
});

it('uses São Paulo day boundaries for counters', () => {
  expect(alertBuckets(new Date('2026-12-11T02:59:59Z'))).toEqual({
    day: 'day_2026-12-10', hour: 'hour_2026-12-10T23',
  });
  expect(alertBuckets(new Date('2026-12-11T03:00:00Z'))).toEqual({
    day: 'day_2026-12-11', hour: 'hour_2026-12-11T00',
  });
});
