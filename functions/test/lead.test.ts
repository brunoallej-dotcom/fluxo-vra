import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildLead, defaultFieldMap, defaultQualifyRules, normalizePhone } from '../src/lead.js';
import { firstName, revenueRange } from '../src/sanitize.js';
import { parsePayload } from '../src/payload.js';

const sample = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url), 'utf8'));
const keys = Object.keys(sample.submission.answers);
const question = (prefix: string): string => {
  const key = keys.find(candidate => candidate.startsWith(prefix));
  if (!key) throw new Error('Missing fixture question');
  return key;
};

function fromAnswers(answers: Record<string, string | string[]> = sample.submission.answers, created_at = sample.submission.created_at) {
  const payload = parsePayload(Buffer.from(JSON.stringify({
    ...sample, submission: { ...sample.submission, answers, created_at },
  })));
  if (!payload) throw new Error('Invalid fixture');
  return buildLead(payload, defaultFieldMap, defaultQualifyRules).lead;
}

it('LF19 parses dates as UTC and preserves unknown formats', () => {
  expect(fromAnswers(undefined, '2026-12-10 13:05:00').submittedAt?.toISOString()).toBe('2026-12-10T13:05:00.000Z');
  expect(fromAnswers(undefined, '10/12/2026')).toMatchObject({ submittedAt: null, submittedAtRaw: '10/12/2026' });
  expect(fromAnswers(undefined, '2026-02-30 13:05:00').submittedAt).toBeNull();
});

it('LF21 stores answers when the email question goes unmapped', () => {
  const handle = 'fixture' + '@' + 'example.invalid';
  const answers = { ...sample.submission.answers };
  expect(fromAnswers({ ...answers, 'E-mail': handle }).mappingOk).toBe(true);
  const lead = fromAnswers({ ...answers, 'Contato eletrônico': handle });
  expect(lead).toMatchObject({ mappingOk: false, contact: { email: null } });
  expect(lead.answers).toContainEqual({ q: 'Contato eletrônico', a: handle });
});

it('LF23 normalizes Brazilian phone formats', () => {
  const local = ['11', '91234', '5678'];
  expect(normalizePhone('(' + local[0] + ') ' + local.slice(1).join('-'))).toBe('55' + local.join(''));
  expect(normalizePhone('+55 ' + local.join(' '))).toBe('55' + local.join(''));
  expect(normalizePhone('1234')).toBeNull();
});

it('LF23 extra treats 10 or 11 foreign digits as domestic per section 3.3', () => {
  const foreign = ['202', '555', '0100'];
  expect(normalizePhone(foreign.join('-'))).toBe('55' + foreign.join(''));
  expect(normalizePhone('+1 ' + foreign.join('-'))).toBe('551' + foreign.join(''));
});

it('LF24 qualifies the real question format, even without email', () => {
  expect(fromAnswers()).toMatchObject({ formQualified: true, mappingOk: false, contact: { email: null } });
});

it('LF25 rejects low or unknown revenue', () => {
  for (const answer of ['Acima de R$ 20 mil até R$ 50 mil.', 'Não sei informar.', 'Ainda não tenho faturamento.']) {
    expect(fromAnswers({ ...sample.submission.answers, [question('6.')]: answer }).formQualified).toBe(false);
  }
});

it('LF26 rejects either weak answer with good revenue', () => {
  for (const [prefix, answer] of [['5.', 'Estou estruturando o negócio e ainda não vendo.'], ['10.', 'Depois de 90 dias.']] as const) {
    expect(fromAnswers({ ...sample.submission.answers, [question(prefix)]: answer }).formQualified).toBe(false);
  }
});

it('LF27 requires the revenue question, while moment can be absent', () => {
  const answers = { ...sample.submission.answers };
  delete answers[question('6.')];
  expect(fromAnswers(answers)).toMatchObject({ formQualified: false, mappingOk: false });
  const noStage = { ...sample.submission.answers };
  delete noStage[question('5.')];
  expect(fromAnswers(noStage).formQualified).toBe(true);
});

it('LF28 ignores case, accents, outer spaces and trailing dots', () => {
  expect(fromAnswers({ ...sample.submission.answers, [question('6.')]: ' ACIMA DE R$ 40 MIL ATE R$ 80 MIL ' }).formQualified).toBe(true);
  expect(fromAnswers({ ...sample.submission.answers, [question('5.')]: ' ESTOU ESTRUTURANDO O NEGOCIO E AINDA NAO VENDO... ' }).formQualified).toBe(false);
});

it('joins multiple choices and removes controls and bidi markers before storage', () => {
  const lead = fromAnswers({ ...sample.submission.answers, 'Extra\u202e': ['A\u0000', 'B\u000a'] });
  expect(lead.answers).toContainEqual({ q: 'Extra', a: 'A, B' });
});

it('repairs orphaned surrogates after truncating stored text', () => {
  const lead = fromAnswers({
    ...sample.submission.answers,
    'Seu nome': 'a'.repeat(119) + '😀',
    Extra: '\ud83d',
  }, 'a'.repeat(31) + '😀');

  expect(lead.contact.name).toBe('a'.repeat(119) + '\ufffd');
  expect(lead.submittedAtRaw).toBe('a'.repeat(31) + '\ufffd');
  expect(lead.answers).toContainEqual({ q: 'Extra', a: '\ufffd' });
});

it('sanitizes and truncates WhatsApp fields', () => {
  expect(firstName('E\u0301rica-de-Oliveira Silva')).toBe('Érica-de-Oliveira');
  expect(firstName('A'.repeat(31))).toHaveLength(30);
  expect(revenueRange('R$ 40 mil./: @')).toBe('R$ 40 mil');
  expect(revenueRange('./:@')).toBe('não informada');
  expect(revenueRange('x'.repeat(41))).toHaveLength(40);
});
