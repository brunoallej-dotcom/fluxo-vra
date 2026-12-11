import { createHmac, createSecretKey, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Timestamp } from 'firebase-admin/firestore';
import { expect, it, vi } from 'vitest';
import type { TokenSlot } from '../src/auth.js';
import { readIngestConfig } from '../src/config.js';
import { handleBrforms } from '../src/handler.js';
import { alertBuckets, ingestLead, recordNotification, type IngestConfig } from '../src/ingest.js';
import { defaultFieldMap, defaultQualifyRules } from '../src/lead.js';
import { logCode, withTokenSlot, type LeadLog } from '../src/log.js';
import { processSubmission } from '../src/process.js';
import type { WhatsAppConfig } from '../src/notify.js';
import { parsePayload } from '../src/payload.js';
import { db, seedOwners } from './firestore.fixture.js';

const sample = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url), 'utf8'));
const weak = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample-weak.json', import.meta.url), 'utf8'));
const leads = db.collection('fluxo_leads');
const tracking = db.collection('fluxo_lead_tracking');
const meta = db.collection('fluxo_lead_meta');
const dayMs = 86_400_000;
const token = 'synthetic-ingest-test-token'.padEnd(43, 'x');
const nextToken = 'synthetic-next-test-token'.padEnd(43, 'y');
const testContactKey = createSecretKey(randomBytes(32));
const config: IngestConfig = {
  fields: defaultFieldMap,
  qualification: defaultQualifyRules,
  owners: ['OwnerD', 'OwnerB', 'OwnerA', 'OwnerC', 'Staff'],
  storeFbclid: false,
  contactHmacKey: testContactKey,
  alerts: {
    allMaxPerDay: 10,
    maxPerHour: 20,
    maxPerDay: 100,
    recipients: new Map([['OwnerB', '55' + '11' + '90000' + '0001']]),
  },
};

function rawBody(id: string, fixture = sample, extra = {}) {
  return Buffer.from(JSON.stringify({ ...fixture, submission: { ...fixture.submission, id, ...extra } }));
}

function distinctContactAnswers(number: number) {
  return {
    ...sample.submission.answers,
    'WhatsApp com DDD': ['11', '90000', String(number).padStart(4, '0')].join(''),
  };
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

it('LF18 extra creates fallback tracking in the same commit as the lead', async () => {
  const id = 'fallback-tracking';
  const fbclid = 'synthetic-fallback-click-id';
  const createdAt = '11/12/2026';
  await ingestLead(db, parsed(id, weak, { fbclid, created_at: createdAt }), {
    ...config, storeFbclid: true,
  });

  const [lead, click] = await db.getAll(leads.doc('brf_' + id), tracking.doc('brf_' + id));
  expect(lead?.data()).toMatchObject({ submittedAt: null, submittedAtRaw: createdAt });
  expect(click?.exists).toBe(true);
  expect(click?.createTime).toEqual(lead?.createTime);
  expect(click?.updateTime).toEqual(click?.createTime);
  const readTimeMs = lead?.get('retainUntil').toMillis() - 365 * dayMs;
  expect(click?.get('fbc')).toBe('fb.1.' + readTimeMs + '.' + fbclid);
  expect(click?.get('expireAt').toMillis()).toBe(readTimeMs + 90 * dayMs);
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

const whatsapp: WhatsAppConfig = {
  accessToken: 'synthetic-whatsapp-test-token', graphVersion: 'v99.0',
  phoneNumberId: '123', templateName: 'novo_lead_qualificado',
};
const phones = new Map(['OwnerA', 'OwnerB', 'OwnerC', 'OwnerD', 'Staff']
  .map((person, index) => [person, '55' + '11' + '90000' + '000' + index]));
const alertConfig = { ...config, alerts: { ...config.alerts, recipients: phones } };
const accepted = () => new Response(null, { status: 200 });
const sendAccepted = async () => accepted();
const apiError = (status: number, code: number) =>
  Response.json({ error: { code, message: 'Sensitive upstream error details' } }, { status });

function connected(send: typeof fetch, runtimeConfig: IngestConfig = alertConfig) {
  const logs: LeadLog[] = [];
  const log = (entry: LeadLog, tokenSlot?: TokenSlot) => { logs.push(withTokenSlot(entry, tokenSlot)); };
  const request = (id: string, fixture = sample, extra = {}, change = {}) =>
    handleBrforms({
      method: 'POST', path: '/brformsWebhook', query: { token }, rawBody: rawBody(id, fixture, extra), ...change,
    }, {
      currentToken: () => token,
      nextToken: () => nextToken,
      allowedFormIds: () => [sample.form.id],
      ingest: (payload, tokenSlot) => processSubmission(payload, {
        reserve: submission => ingestLead(db, submission, runtimeConfig),
        record: (leadId, result) => recordNotification(db, leadId, result),
        whatsapp: () => whatsapp,
        send,
        log: entry => log(entry, tokenSlot),
      }),
      onReject: (reason, tokenSlot) => log({ result: `rejected:${reason}` }, tokenSlot),
      onFailure: (error, tokenSlot) => log({ result: 'rejected:write', code: logCode(error) }, tokenSlot),
    });
  return { request, logs };
}

async function seedCount(kind: 'day' | 'hour', counts: Record<string, number>) {
  const time = (await meta.doc('rotation').get()).readTime.toMillis();
  const buckets = new Set([time, time + 60_000].map(value => alertBuckets(new Date(value))[kind]));
  for (const bucket of buckets) {
    await meta.doc(bucket).set({
      ...counts,
      expireAt: Timestamp.fromMillis(time + 7 * dayMs),
    });
  }
}

it('LF08 sends once on an authenticated duplicate replay', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request } = connected(send, { ...alertConfig, alerts: { ...alertConfig.alerts, allMaxPerDay: 0 } });
  expect(await request('duplicate')).toBe(204);
  await leads.doc('brf_duplicate').update({ status: 'contacted' });
  expect(await request('duplicate')).toBe(204);
  expect(send).toHaveBeenCalledOnce();
  expect((await leads.doc('brf_duplicate').get()).get('status')).toBe('contacted');
});

it('LF10 sends the template only to configured active CEOs', async () => {
  await seedOwners();
  const send = vi.fn<typeof fetch>(async () => accepted());
  const { request } = connected(send);
  expect(await request('notify-all', sample, { recipients: ['untrusted'], phone: 'untrusted' })).toBe(204);
  expect(send).toHaveBeenCalledTimes(3);
  const bodies = send.mock.calls.map(([url, options]) => {
    expect(url).toBe('https://graph.facebook.com/v99.0/123/messages');
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options?.method).toBe('POST');
    return JSON.parse(String(options?.body));
  });
  expect(bodies.map(body => body.to)).toEqual([phones.get('OwnerB'), phones.get('OwnerA'), phones.get('OwnerC')]);
  for (const body of bodies) {
    expect(body.template).toEqual({
      name: 'novo_lead_qualificado', language: { code: 'pt_BR' },
      components: [
        { type: 'body', parameters: ['Ana', 'Acima de R$ 40 mil até R$ 80 mil', 'OwnerB'].map(text => ({ type: 'text', text })) },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'brf_notify-all' }] },
      ],
    });
  }
  expect((await leads.doc('brf_notify-all').get()).get('notify')).toMatchObject({
    status: 'sent', mode: 'all', recipients: 3, okCount: 3, errorCodes: [], at: expect.any(Timestamp),
  });
});

it('P4 sends the configured revenue band and keeps the supplied answer in Firestore', async () => {
  await seedOwners();
  const send = vi.fn<typeof fetch>(async () => accepted());
  const canonical = 'Acima de R$ 100 mil';
  const question = '6. Qual é o faturamento bruto mensal aproximado da empresa?';
  const supplied = canonical.toUpperCase() + ' ligue ' + ['202', '555', '0100'].join('');
  const { request } = connected(send, {
    ...alertConfig,
    qualification: {
      ...alertConfig.qualification,
      revenue: { aliases: [question], prefixes: [canonical] },
    },
  });

  expect(await request('canonical-revenue', sample, {
    answers: { ...sample.submission.answers, [question]: supplied },
  })).toBe(204);
  expect(send).toHaveBeenCalledTimes(3);
  for (const [, options] of send.mock.calls) {
    const message = JSON.parse(String(options?.body));
    expect(message.template.components[0].parameters[1].text).toBe(canonical);
  }
  expect((await leads.doc('brf_canonical-revenue').get()).data()).toMatchObject({
    formQualified: true, revenueRange: supplied,
  });
});

it('P4 logs the authenticated slot without logging either credential', async () => {
  const send = vi.fn(sendAccepted);
  const { request, logs } = connected(send);
  expect(await request('slot-proof', weak)).toBe(204);
  expect(await request('slot-proof', weak, {}, { query: { token: nextToken } })).toBe(204);
  expect(await request('slot-proof', weak, {}, {
    query: { token: nextToken }, rawBody: Buffer.from('{'),
  })).toBe(400);
  expect(await request('slot-proof', weak, {}, { query: { token: 'wrong-slot-fixture' } })).toBe(404);
  expect(logs.map(logEntry => ({
    result: logEntry.result,
    ...('tokenSlot' in logEntry ? { tokenSlot: logEntry.tokenSlot } : {}),
  }))).toEqual([
    { result: 'created', tokenSlot: 'current' },
    { result: 'duplicate', tokenSlot: 'next' },
    { result: 'rejected:payload', tokenSlot: 'next' },
    { result: 'rejected:token' },
  ]);
  for (const credential of [token, nextToken, 'wrong-slot-fixture']) {
    expect(JSON.stringify(logs)).not.toContain(credential);
  }
});

it('LF11 sends the 11th lead only to its owner', async () => {
  await seedOwners();
  await seedCount('day', { qualified: 10 });
  const send = vi.fn<typeof fetch>(async () => accepted());
  const { request } = connected(send);
  expect(await request('notify-owner')).toBe(204);
  expect(send).toHaveBeenCalledOnce();
  expect(JSON.parse(String(send.mock.calls[0]?.[1]?.body)).to).toBe(phones.get('OwnerB'));
  expect((await leads.doc('brf_notify-owner').get()).get('notify')).toMatchObject({
    status: 'sent', mode: 'owner', recipients: 1,
  });
});

it('LF11 extra counts organic intake and still sends the 10th qualified lead to all active owners', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request } = connected(send);
  for (let number = 1; number <= 10; number += 1) {
    expect(await request('organic-' + number, sample, { answers: distinctContactAnswers(number) })).toBe(204);
  }
  expect(send).toHaveBeenCalledTimes(30);
  expect((await leads.doc('brf_organic-10').get()).get('notify')).toMatchObject({
    mode: 'all', status: 'sent', recipients: 3,
  });
  const counters = (await meta.get()).docs;
  for (const [prefix, field] of [['day_', 'qualified'], ['day_', 'alerts'], ['hour_', 'alerts']] as const) {
    const total = counters.filter(doc => doc.id.startsWith(prefix))
      .reduce((count, doc) => count + Number(doc.get(field)), 0);
    expect(total).toBe(10);
  }
}, 10_000);

it('LF12 caps the 21st alert in an hour without dropping the lead', async () => {
  await seedOwners();
  await seedCount('hour', { alerts: 20 });
  const send = vi.fn(sendAccepted);
  const { request } = connected(send);
  expect(await request('hourly-cap')).toBe(204);
  expect(send).not.toHaveBeenCalled();
  expect((await leads.doc('brf_hourly-cap').get()).get('notify')).toMatchObject({ status: 'capped', recipients: 0 });
});

it.each([
  { limit: 100, configured: undefined },
  { limit: 2, configured: '2' },
])('LF29 allows exactly $limit daily alerts even when earlier leads did not send', async ({ limit, configured }) => {
  await seedOwners();
  await seedCount('day', { qualified: 150, alerts: limit - 1 });
  stubIngestParams();
  vi.stubEnv('ALERT_MAX_PER_DAY', configured);
  try {
    const send = vi.fn(sendAccepted);
    const { request } = connected(send, readIngestConfig());
    expect(await request('last-daily-alert')).toBe(204);
    expect(await request('daily-cap')).toBe(204);
    const last = await leads.doc('brf_last-daily-alert').get();
    expect(last.get('notify')).toMatchObject({ status: 'sent', mode: 'owner' });
    expect((await leads.doc('brf_daily-cap').get()).data()).toMatchObject({
      formQualified: true, status: 'new', notify: { status: 'capped', recipients: 0 },
    });
    expect(send).toHaveBeenCalledOnce();
    const day = alertBuckets(last.get('receivedAt').toDate()).day;
    expect((await meta.doc(day).get()).data()).toMatchObject({ qualified: 152, alerts: limit });
  } finally {
    vi.unstubAllEnvs();
  }
});

it('LF30 reserves one alert for concurrent submissions sharing a phone for 24 hours', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request, logs } = connected(send);
  const phone = ['11', '90000', '0001'];
  const firstAnswers = {
    ...sample.submission.answers,
    'WhatsApp com DDD': '(' + phone[0] + ') ' + phone.slice(1).join('-'),
    'E-mail': 'first@example.invalid',
  };
  const nextAnswers = {
    ...sample.submission.answers, 'WhatsApp com DDD': '+55 ' + phone.join(' '), 'E-mail': 'second@example.invalid',
  };

  expect(await Promise.all([
    request('phone-a', sample, { answers: firstAnswers }),
    request('phone-b', sample, { answers: nextAnswers }),
  ])).toEqual([204, 204]);
  expect(send.mock.calls.length).toBe(3);
  const submissions = await db.getAll(leads.doc('brf_phone-a'), leads.doc('brf_phone-b'));
  expect(submissions.map(doc => doc.get('notify.status')).sort()).toEqual(['duplicate_contact', 'sent']);
  const sent = submissions.find(doc => doc.get('notify.status') === 'sent');
  expect(sent?.get('status')).toBe('new');
  const windows = alertBuckets(sent?.get('receivedAt').toDate());
  expect((await meta.doc(windows.day).get()).data()).toMatchObject({ qualified: 2, alerts: 1 });
  expect((await meta.doc(windows.hour).get()).get('alerts')).toBe(1);

  const digest = createHmac('sha256', testContactKey).update('phone:55' + phone.join('')).digest('hex');
  const ref = meta.doc('contact_v1_' + digest);
  const marker = await ref.get();
  expect(marker.data()).toEqual({ expireAt: expect.any(Timestamp) });
  expect(marker.createTime).toEqual(sent?.createTime);
  expect(marker.updateTime).toEqual(marker.createTime);
  const expiryMs = marker.get('expireAt').toMillis();
  expect(Math.abs(expiryMs - sent?.get('receivedAt').toMillis() - dayMs)).toBeLessThan(10_000);
  expect(JSON.stringify(logs)).not.toContain(digest);

  await ref.update({ expireAt: Timestamp.fromMillis(marker.readTime.toMillis() - 1) });
  expect(await request('phone-after-window', sample, { answers: nextAnswers })).toBe(204);
  expect(send.mock.calls.length).toBe(6);
  expect((await leads.doc('brf_phone-after-window').get()).get('notify.status')).toBe('sent');
  expect((await ref.get()).get('expireAt').toMillis()).toBeGreaterThan(expiryMs);
}, 12_000);

it('LF31 uses normalized email only when a Brazilian phone is unavailable', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request } = connected(send);
  const email = 'contact@example.invalid';
  const answers = { ...sample.submission.answers, 'WhatsApp com DDD': 'sem telefone' };
  expect(await request('email-a', sample, { answers: { ...answers, 'E-mail': ' ' + email.toUpperCase() + ' ' } })).toBe(204);
  expect(await request('email-b', sample, { answers: { ...answers, 'E-mail': email } })).toBe(204);
  expect(send.mock.calls.length).toBe(3);
  expect((await leads.doc('brf_email-b').get()).data()).toMatchObject({
    contact: { email, phoneE164: null }, notify: { status: 'duplicate_contact', recipients: 0 },
  });
  const digest = createHmac('sha256', testContactKey).update('email:' + email).digest('hex');
  expect((await meta.doc('contact_v1_' + digest).get()).data()).toEqual({ expireAt: expect.any(Timestamp) });
});

it('LF13 assigns weak leads without any WhatsApp send', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request } = connected(send);
  expect(await request('not-qualified', weak)).toBe(204);
  expect(send).not.toHaveBeenCalled();
  expect((await leads.doc('brf_not-qualified').get()).data()).toMatchObject({
    formQualified: false, assignedTo: 'OwnerB', notify: { status: 'not_qualified' },
  });
});

it('LF14 retries server errors, rate limits and timeouts, and records failures', async () => {
  await seedOwners();
  const solo = { ...alertConfig, alerts: { ...alertConfig.alerts, allMaxPerDay: 0 } };
  const attemptDurations: number[] = [];
  const hang: typeof fetch = async (_url, options) => new Promise((_resolve, reject) => {
    const signal = options?.signal;
    if (!signal || signal.aborted) {
      reject(new Error('A fresh abort signal is required per attempt'));
      return;
    }
    const start = performance.now();
    signal.addEventListener('abort', () => {
      attemptDurations.push(performance.now() - start);
      reject(signal.reason);
    }, { once: true });
  });
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(apiError(500, 42)).mockResolvedValueOnce(accepted())
    .mockResolvedValueOnce(apiError(400, 131000))
    .mockImplementationOnce(hang).mockImplementationOnce(hang)
    .mockResolvedValueOnce(apiError(429, 4)).mockResolvedValueOnce(accepted());
  const { request } = connected(send, solo);
  for (const [id, status, errorCodes, totalRequests] of [
    ['recovered', 'sent', [], 2], ['rejected', 'failed', ['131000'], 3],
    ['timeout', 'failed', ['timeout'], 5], ['rate-limit', 'sent', [], 7],
  ] as const) {
    expect(await request(id, sample, { answers: distinctContactAnswers(totalRequests) })).toBe(204);
    expect(send).toHaveBeenCalledTimes(totalRequests);
    expect((await leads.doc('brf_' + id).get()).get('notify')).toMatchObject({ status, errorCodes });
  }
  expect(attemptDurations).toHaveLength(2);
  for (const duration of attemptDurations) {
    expect(duration).toBeGreaterThanOrEqual(2_950);
    expect(duration).toBeLessThan(4_000);
  }
}, 12_000);

it('LF15 cleans the first name before removing the form field line break', async () => {
  await seedOwners();
  const send = vi.fn<typeof fetch>(async () => accepted());
  const solo = { ...alertConfig, alerts: { ...alertConfig.alerts, allMaxPerDay: 0 } };
  const { request } = connected(send, solo);
  for (const [index, [name, expected]] of [
    ['Ana\nhttps://x.invalid pague', 'Ana'], ['<b>Zé</b>', 'Sem nome'], ['   ', 'Sem nome'],
  ].entries()) {
    expect(await request('name' + index, sample, { answers: { ...distinctContactAnswers(index), 'Seu nome': name } })).toBe(204);
    const body = JSON.parse(String(send.mock.calls[index]?.[1]?.body));
    expect(body.template.components[0].parameters[0].text).toBe(expected);
  }
});

it('records partial deliveries and excludes error messages and contact details from logs', async () => {
  await seedOwners();
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(accepted())
    .mockResolvedValueOnce(apiError(400, 12))
    .mockResolvedValueOnce(Response.json({ error: { code: 'private@example.invalid' } }, { status: 400 }));
  const { request, logs } = connected(send);
  const email = 'person' + '@' + 'example.invalid';
  const answers = { ...sample.submission.answers, 'E-mail': email };
  expect(await request('partial', sample, { answers })).toBe(204);
  expect((await leads.doc('brf_partial').get()).get('notify')).toMatchObject({
    status: 'partial', okCount: 1, recipients: 3, errorCodes: ['12', '400'],
  });
  expect(await request('partial', sample, { answers })).toBe(204);
  expect(await request('denied', sample, { answers }, { query: { token: 'wrong-fixture' } })).toBe(404);
  expect(await request('invalid', sample, {}, { rawBody: Buffer.from('{') })).toBe(400);
  expect(await request('../fluxo_users/test')).toBe(400);
  expect((await leads.get()).size).toBe(1);
  expect(logs).toEqual([
    { result: 'created', leadId: 'brf_partial', formId: sample.form.id, mode: 'all', recipients: 3, okCount: 1, code: '12', tokenSlot: 'current' },
    { result: 'duplicate', leadId: 'brf_partial', formId: sample.form.id, tokenSlot: 'current' },
    { result: 'rejected:token' }, { result: 'rejected:payload', tokenSlot: 'current' },
    { result: 'rejected:submission_id', tokenSlot: 'current' },
  ]);
  for (const secret of [token, whatsapp.accessToken, email, 'private@example.invalid', 'https://', 'Ana', 'Sensitive upstream']) {
    expect(JSON.stringify(logs)).not.toContain(secret);
  }
});

it('LF20 logs only an allowlisted error code and answers 503 on a write failure', async () => {
  const logs: LeadLog[] = [];
  const error = Object.assign(new Error('Sensitive error details'), { code: 'unavailable' });
  expect(await handleBrforms({
    method: 'POST', path: '/brformsWebhook', query: { token }, rawBody: rawBody('write-failed'),
  }, {
    currentToken: () => token, nextToken: () => '', allowedFormIds: () => [sample.form.id],
    ingest: async () => { throw error; },
    onReject: vi.fn(),
    onFailure: (caught, tokenSlot) => { logs.push(withTokenSlot({ result: 'rejected:write', code: logCode(caught) }, tokenSlot)); },
  })).toBe(503);
  expect(logs).toEqual([{ result: 'rejected:write', code: 'unavailable', tokenSlot: 'current' }]);
  expect(logCode({ code: 'private@example.invalid' })).toBe('unknown');
});


function stubIngestParams() {
  vi.stubEnv('FIELD_MAP', JSON.stringify(defaultFieldMap));
  vi.stubEnv('QUALIFY_RULES', JSON.stringify(defaultQualifyRules));
  vi.stubEnv('LEAD_OWNERS', 'OwnerB');
  vi.stubEnv('ALERT_RECIPIENTS', JSON.stringify(Object.fromEntries(phones)));
  vi.stubEnv('ALERT_ALL_MAX_PER_DAY', '10');
  vi.stubEnv('ALERT_MAX_PER_HOUR', '20');
  vi.stubEnv('ALERT_MAX_PER_DAY', undefined);
  vi.stubEnv('STORE_FBCLID', 'false');
  vi.stubEnv('CONTACT_HMAC_KEY', testContactKey.export().toString('base64url'));
}

it.each([
  ['ALERT_RECIPIENTS', '{'],
  ['ALERT_MAX_PER_DAY', '-1'],
  ['ALERT_ALL_MAX_PER_DAY', '-1'],
  ['ALERT_MAX_PER_HOUR', '20oops'],
  ['STORE_FBCLID', 'unknown'],
  ['CONTACT_HMAC_KEY', ''],
  ['CONTACT_HMAC_KEY', 'short-fixture'],
])('accepts an intake when %s is invalid and logs only the config code', async (name, value) => {
  await seedOwners();
  stubIngestParams();
  vi.stubEnv(name, value);
  try {
    const send = vi.fn(sendAccepted);
    const { request, logs } = connected(send, readIngestConfig());
    expect(await request('invalid-alert-config', sample, { fbclid: 'synthetic-click' })).toBe(204);
    expect(send).not.toHaveBeenCalled();
    expect((await leads.doc('brf_invalid-alert-config').get()).data()).toMatchObject({
      assignedTo: 'OwnerB', notify: { status: 'no_recipients', recipients: 0, errorCodes: [] },
    });
    expect((await tracking.doc('brf_invalid-alert-config').get()).exists).toBe(false);
    expect(logs).toEqual([{
      result: 'created', leadId: 'brf_invalid-alert-config', formId: sample.form.id,
      code: 'invalid_config', mode: 'all', okCount: 0, recipients: 0, tokenSlot: 'current',
    }]);
  } finally {
    vi.unstubAllEnvs();
  }
});

it('reports no recipients without sending if the owner has no configured phone', async () => {
  await seedOwners();
  const send = vi.fn(sendAccepted);
  const { request, logs } = connected(send, {
    ...alertConfig, alerts: { ...alertConfig.alerts, recipients: new Map() },
  });
  expect(await request('no-recipient')).toBe(204);
  expect(send).not.toHaveBeenCalled();
  expect((await leads.doc('brf_no-recipient').get()).get('notify')).toMatchObject({ status: 'no_recipients' });
  expect(logs[0]).toMatchObject({ result: 'created', code: 'no_recipients' });
});
