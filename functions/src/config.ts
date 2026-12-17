import { createSecretKey, type KeyObject } from 'node:crypto';
import { defineInt, defineSecret, defineString } from 'firebase-functions/params';
import type { IngestConfig } from './ingest.js';
import { defaultFieldMap, defaultQualifyRules, type QualifyRules } from './lead.js';
import type { AlertConfig, WhatsAppConfig } from './notify.js';
import { isRecord } from './payload.js';

export const tokenCurrent = defineSecret('BRFORMS_TOKEN_CURRENT');
export const tokenNext = defineSecret('BRFORMS_TOKEN_NEXT');
const whatsappToken = defineSecret('WHATSAPP_TOKEN');
const alertRecipients = defineSecret('ALERT_RECIPIENTS');
const contactHmacKey = defineSecret('CONTACT_HMAC_KEY');
export const boundSecrets = [tokenCurrent, tokenNext, whatsappToken, alertRecipients, contactHmacKey];

const forms = defineString('ALLOWED_FORM_IDS', { default: '' });
const fields = defineString('FIELD_MAP', { default: JSON.stringify(defaultFieldMap) });
const qualification = defineString('QUALIFY_RULES', { default: JSON.stringify(defaultQualifyRules) });
const owners = defineString('LEAD_OWNERS', { default: 'Bruno,Julia,Xavier,Rose' });
const defaultAllMaxPerDay = 10;
const defaultMaxPerHour = 20;
const defaultMaxPerDay = 100;
const allMax = defineInt('ALERT_ALL_MAX_PER_DAY', { default: defaultAllMaxPerDay });
const maxHourly = defineInt('ALERT_MAX_PER_HOUR', { default: defaultMaxPerHour });
const maxDaily = defineInt('ALERT_MAX_PER_DAY', { default: defaultMaxPerDay });
const storeFbclid = defineString('STORE_FBCLID', { default: 'true' });
const phoneNumberId = defineString('WHATSAPP_PHONE_NUMBER_ID', { default: '' });
const templateName = defineString('WHATSAPP_TEMPLATE_NAME', { default: 'novo_lead_qualificado' });
const graphVersion = defineString('GRAPH_API_VERSION', { default: '' });

// Outside the Functions CLI, .value() reads process.env but does not apply declared defaults.
export function applyServerDefaults(): void {
  for (const secret of boundSecrets) process.env[secret.name] ??= '';
  for (const param of [fields, qualification, owners, allMax, maxHourly, maxDaily, storeFbclid, templateName]) {
    if (!process.env[param.name]) process.env[param.name] = String(param.options.default);
  }
}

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

function readAlertLimit(name: string, fallback: number): number {
  // Firebase's integer parameter getter accepts numeric prefixes of malformed values.
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const limit = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(limit)) invalidConfig();
  return limit;
}

function readAlertConfig(tracking: string): AlertConfig {
  try {
    if (tracking !== 'true' && tracking !== 'false') invalidConfig();
    const allMaxPerDay = readAlertLimit(allMax.name, defaultAllMaxPerDay);
    const maxPerHour = readAlertLimit(maxHourly.name, defaultMaxPerHour);
    const maxPerDay = readAlertLimit(maxDaily.name, defaultMaxPerDay);
    const recipients = new Map<string, string>();
    for (const [personId, phone] of Object.entries(jsonObject(alertRecipients.value() || '{}'))) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(personId) || typeof phone !== 'string' || !/^55\d{10,11}$/.test(phone)) {
        invalidConfig();
      }
      recipients.set(personId, phone);
    }
    return { allMaxPerDay, maxPerHour, maxPerDay, recipients };
  } catch {
    return {
      allMaxPerDay: defaultAllMaxPerDay, maxPerHour: defaultMaxPerHour, maxPerDay: defaultMaxPerDay,
      recipients: new Map(), configurationError: 'invalid_config',
    };
  }
}

function readContactHmacKey(): KeyObject | null {
  const encoded = contactHmacKey.value();
  if (!/^[A-Za-z0-9_-]{43}$/.test(encoded)) return null;
  const key = Buffer.from(encoded, 'base64url');
  return key.length === 32 && key.toString('base64url') === encoded ? createSecretKey(key) : null;
}

export function readIngestConfig(): IngestConfig {
  const map = jsonObject(fields.value());
  const rules = jsonObject(qualification.value());
  const tracking = storeFbclid.value();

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
    alerts: readAlertConfig(tracking),
    contactHmacKey: readContactHmacKey(),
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
