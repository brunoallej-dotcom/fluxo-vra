import type { BrformsPayload } from './payload.js';

export interface FieldMap {
  name: readonly string[];
  email: readonly string[];
  phoneRaw: readonly string[];
  revenueRange: readonly string[];
}

interface QualificationField {
  aliases: readonly string[];
  prefixes: readonly string[];
}

export interface QualifyRules {
  revenue: QualificationField;
  companyStage: QualificationField;
  startTiming: QualificationField;
}

const revenueAliases = [
  '6. Qual é o faturamento bruto mensal aproximado da empresa?', 'Faturamento',
];

export const defaultFieldMap: FieldMap = {
  name: ['Seu nome', 'Nome', 'Nome completo'],
  email: ['E-mail', 'Email', 'Seu e-mail'],
  phoneRaw: ['WhatsApp com DDD', 'WhatsApp', 'Telefone com DDD', 'Telefone'],
  revenueRange: revenueAliases,
};

export const defaultQualifyRules: QualifyRules = {
  revenue: {
    aliases: revenueAliases,
    prefixes: ['Acima de R$ 40 mil até R$ 80 mil', 'Acima de R$ 50 mil até R$ 100 mil', 'Acima de R$ 100 mil'],
  },
  companyStage: {
    aliases: ['5. Em qual momento sua empresa está?'],
    prefixes: ['Comecei a vender e estou formando minha base de clientes', 'Estou estruturando o negócio e ainda não vendo'],
  },
  startTiming: {
    aliases: ['10. Quando pretende iniciar as melhorias no seu negócio?'],
    prefixes: ['Depois de 90 dias', 'Estou pesquisando e ainda não defini um prazo'],
  },
};

export function cleanText(value: string, limit: number): string {
  return value.replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').slice(0, limit).toWellFormed();
}

function folded(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function matchingPrefix(answer: string | undefined, prefixes: readonly string[]): string | undefined {
  const value = folded(answer ?? '').replace(/\.+$/, '');
  return prefixes.find(prefix => {
    const normalized = folded(prefix).replace(/\.+$/, '');
    return normalized !== '' && value.startsWith(normalized);
  });
}

export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) return '55' + digits;
  return /^55\d{10,11}$/.test(digits) ? digits : null;
}

function normalizeEmail(value: string): string | null {
  const email = cleanText(value, value.length).trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function submittedDate(raw: string): Date | null {
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw) || raw.startsWith('0000')) return null;
  const iso = raw.replace(' ', 'T') + '.000Z';
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString() === iso ? date : null;
}

function optionalText(value: string | null | undefined, limit: number): string | null {
  return value == null ? null : cleanText(value, limit);
}

function landingAttribution(raw: string | null | undefined) {
  let url: URL | undefined;
  try {
    if (raw) {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') url = parsed;
    }
  } catch {
    // Invalid landing URLs carry no attribution.
  }
  const digits = (key: string): string | null => {
    const value = url?.searchParams.get(key);
    return value && /^\d{1,32}$/.test(value) ? value : null;
  };
  return {
    campaignId: digits('campaign_id'),
    adsetId: digits('adset_id'),
    adId: digits('ad_id'),
    landingPath: optionalText(url?.pathname, 300),
  };
}

export function buildLead(payload: BrformsPayload, fields: FieldMap, rules: QualifyRules) {
  const { form, events, submission } = payload;
  const answersByQuestion = new Map<string, string>();
  for (const { question, answer } of submission.answers) {
    const key = folded(question);
    if (!answersByQuestion.has(key)) answersByQuestion.set(key, answer);
  }
  const lookup = (aliases: readonly string[]): string | undefined => {
    for (const alias of aliases) {
      const answer = answersByQuestion.get(folded(alias));
      if (answer !== undefined) return answer;
    }
    return undefined;
  };

  const name = lookup(fields.name);
  const email = lookup(fields.email);
  const phone = lookup(fields.phoneRaw);
  const revenue = lookup(fields.revenueRange);
  const qualifyingRevenue = lookup(rules.revenue.aliases);
  const companyStage = lookup(rules.companyStage.aliases);
  const startTiming = lookup(rules.startTiming.aliases);
  const matchedRevenueBand = matchingPrefix(qualifyingRevenue, rules.revenue.prefixes);
  const formQualified = matchedRevenueBand !== undefined &&
    matchingPrefix(companyStage, rules.companyStage.prefixes) === undefined &&
    matchingPrefix(startTiming, rules.startTiming.prefixes) === undefined;

  const source = submission.optional;
  const lead = {
    schemaVersion: 1 as const,
    source: 'brforms' as const,
    formId: cleanText(form.id, 120),
    formTitle: cleanText(form.title, 120),
    submissionId: submission.id,
    submittedAt: submittedDate(submission.createdAt),
    submittedAtRaw: cleanText(submission.createdAt, 32),
    events: events.map(event => cleanText(event, 64)),
    formQualified,
    contact: {
      name: cleanText(name ?? '', 120),
      email: normalizeEmail(email ?? ''),
      phoneRaw: cleanText(phone ?? '', 40),
      phoneE164: normalizePhone(phone ?? ''),
    },
    revenueRange: optionalText(revenue, 80),
    answers: submission.answers.slice(0, 40).map(({ question, answer }) => ({
      q: cleanText(question, 200),
      a: cleanText(answer, 2000),
    })),
    mappingOk: [name, email, phone, revenue, qualifyingRevenue].every(value => value !== undefined),
    attribution: {
      utmSource: optionalText(source.utm_source, 200),
      utmMedium: optionalText(source.utm_medium, 200),
      utmCampaign: optionalText(source.utm_campaign, 200),
      utmContent: optionalText(source.utm_content, 200),
      utmTerm: optionalText(source.utm_term, 200),
      ...landingAttribution(source.landing_url),
      country: optionalText(source.country, 64),
    },
  };
  return { lead, templateName: name ?? '', templateRevenueBand: matchedRevenueBand ?? null };
}
