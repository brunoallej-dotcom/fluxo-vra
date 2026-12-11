import { defineInt, defineSecret, defineString } from 'firebase-functions/params';
import type { IngestConfig } from './ingest.js';
import { defaultFieldMap, defaultQualifyRules, type QualifyRules } from './lead.js';
import type { WhatsAppConfig } from './notify.js';
import { isRecord } from './payload.js';

export const tokenCurrent = defineSecret('BRFORMS_TOKEN_CURRENT');
export const tokenNext = defineSecret('BRFORMS_TOKEN_NEXT');
const whatsappToken = defineSecret('WHATSAPP_TOKEN');
const alertRecipients = defineSecret('ALERT_RECIPIENTS');
export const boundSecrets = [tokenCurrent, tokenNext, whatsappToken, alertRecipients];

const forms = defineString('ALLOWED_FORM_IDS', { default: '' });
const fields = defineString('FIELD_MAP', { default: JSON.stringify(defaultFieldMap) });
const qualification = defineString('QUALIFY_RULES', { default: JSON.stringify(defaultQualifyRules) });
const owners = defineString('LEAD_OWNERS', { default: 'Bruno,Julia,Xavier,Rose' });
const allMax = defineInt('ALERT_ALL_MAX_PER_DAY', { default: 10 });
const maxHourly = defineInt('ALERT_MAX_PER_HOUR', { default: 20 });
const storeFbclid = defineString('STORE_FBCLID', { default: 'true' });
const phoneNumberId = defineString('WHATSAPP_PHONE_NUMBER_ID', { default: '' });
const templateName = defineString('WHATSAPP_TEMPLATE_NAME', { default: 'novo_lead_qualificado' });
const graphVersion = defineString('GRAPH_API_VERSION', { default: '' });

function csv(raw: string): string[] {
  return raw.split(',').map(item => item.trim()).filter(Boolean);
}

export function allowedFormIds(): string[] {
  return csv(forms.value());
}

function invalidConfig(): never {
  throw Object.assign(new Error('Invalid leads configuration'), { code: 'invalid_config' });
}

function jsonObject(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    invalidConfig();
  }
  if (!isRecord(parsed)) invalidConfig();
  return parsed;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string' && !!item.trim())) {
    invalidConfig();
  }
  return value;
}

function questionRule(value: unknown): QualifyRules['revenue'] {
  if (!isRecord(value)) invalidConfig();
  return { aliases: stringList(value.aliases), prefixes: stringList(value.prefixes) };
}

export function readIngestConfig(): IngestConfig {
  const map = jsonObject(fields.value());
  const rules = jsonObject(qualification.value());
  const recipients = new Map<string, string>();
  for (const [personId, phone] of Object.entries(jsonObject(alertRecipients.value() || '{}'))) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(personId) || typeof phone !== 'string' || !/^55\d{10,11}$/.test(phone)) {
      invalidConfig();
    }
    recipients.set(personId, phone);
  }
  const allMaxPerDay = allMax.value();
  const maxPerHour = maxHourly.value();
  if (![allMaxPerDay, maxPerHour].every(value => Number.isSafeInteger(value) && value >= 0)) invalidConfig();

  const tracking = storeFbclid.value();
  if (tracking !== 'true' && tracking !== 'false') invalidConfig();

  return {
    fields: {
      name: stringList(map.name), email: stringList(map.email),
      phoneRaw: stringList(map.phoneRaw), revenueRange: stringList(map.revenueRange),
    },
    qualification: {
      revenue: questionRule(rules.revenue),
      companyStage: questionRule(rules.companyStage),
      startTiming: questionRule(rules.startTiming),
    },
    owners: csv(owners.value()),
    storeFbclid: tracking === 'true',
    alerts: { allMaxPerDay, maxPerHour, recipients },
  };
}

export function readWhatsAppConfig(): WhatsAppConfig {
  return {
    accessToken: whatsappToken.value(),
    graphVersion: graphVersion.value(),
    phoneNumberId: phoneNumberId.value(),
    templateName: templateName.value(),
  };
}
