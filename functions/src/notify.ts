import { isRecord } from './payload.js';
import { firstName, revenueRange } from './sanitize.js';

export interface LeadOwner {
  personId: string;
  name: string;
}

export interface AlertConfig {
  allMaxPerDay: number;
  maxPerHour: number;
  maxPerDay: number;
  recipients: ReadonlyMap<string, string>;
  configurationError?: 'invalid_config';
}

export type NotifyMode = 'all' | 'owner';
export type NotifyStatus = 'sent' | 'partial' | 'failed' | 'capped' | 'not_qualified' | 'no_recipients' | 'duplicate_contact';

export interface NotifyResult {
  status: NotifyStatus;
  mode: NotifyMode | null;
  recipients: number;
  okCount: number;
  errorCodes: string[];
}

export interface NotificationPlan {
  initial: NotifyResult;
  phones: string[];
  configurationError?: 'invalid_config';
}

export function planNotification(
  qualified: boolean,
  owner: LeadOwner | null,
  activeOwners: readonly LeadOwner[],
  counts: { dailyQualified: number; dailyAlerts: number; hourlyAlerts: number },
  config: AlertConfig,
): NotificationPlan {
  const skipped = (status: NotifyStatus, mode: NotifyMode | null = null): NotificationPlan => ({
    initial: { status, mode, recipients: 0, okCount: 0, errorCodes: [] },
    phones: [],
    ...(config.configurationError ? { configurationError: config.configurationError } : {}),
  });

  if (!owner) return skipped('no_recipients');
  if (!qualified) return skipped('not_qualified');

  const mode = counts.dailyQualified <= config.allMaxPerDay ? 'all' : 'owner';
  const phones = [...new Set((mode === 'all' ? activeOwners : [owner])
    .map(({ personId }) => config.recipients.get(personId))
    .filter((phone): phone is string => phone !== undefined && /^55\d{10,11}$/.test(phone)))];
  if (!phones.length) return skipped('no_recipients', mode);
  if (counts.hourlyAlerts >= config.maxPerHour || counts.dailyAlerts >= config.maxPerDay) return skipped('capped', mode);

  return {
    // If processing stops after commit, the lead remains visible with a failed alert.
    initial: { status: 'failed', mode, recipients: phones.length, okCount: 0, errorCodes: [] },
    phones,
  };
}

export interface WhatsAppConfig {
  accessToken: string;
  graphVersion: string;
  phoneNumberId: string;
  templateName: string;
}

export interface AlertContent {
  id: string;
  name: string;
  revenueBand: string | null;
  ownerName: string;
}

async function errorCode(response: Response): Promise<string> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return String(response.status);
  }
  const code = isRecord(body) && isRecord(body.error) ? body.error.code : undefined;
  return typeof code === 'number' && Number.isSafeInteger(code) && code > 0
    ? String(code) : String(response.status);
}

export async function sendNotifications(
  plan: NotificationPlan,
  content: AlertContent,
  config: WhatsAppConfig,
  send: typeof fetch,
): Promise<NotifyResult> {
  if (plan.phones.length === 0) return plan.initial;
  const { phoneNumberId, graphVersion, templateName, accessToken } = config;
  if (!/^\d{1,32}$/.test(phoneNumberId) || !/^v\d{1,3}\.\d{1,2}$/.test(graphVersion) ||
      !/^[a-z0-9_]{1,512}$/.test(templateName) || !accessToken) {
    return { ...plan.initial, errorCodes: ['invalid_config'] };
  }

  const endpoint = 'https://graph.facebook.com/' + graphVersion + '/' + phoneNumberId + '/messages';
  const textParameter = (text: string) => ({ type: 'text', text });
  const template = {
    name: templateName,
    language: { code: 'pt_BR' },
    components: [
      {
        type: 'body',
        parameters: [firstName(content.name), revenueRange(content.revenueBand), firstName(content.ownerName)].map(textParameter),
      },
      { type: 'button', sub_type: 'url', index: '0', parameters: [textParameter(content.id)] },
    ],
  };

  const sendTo = async (phone: string): Promise<string | null> => {
    const body = JSON.stringify({ messaging_product: 'whatsapp', to: phone, type: 'template', template });
    for (const retry of [false, true]) {
      const signal = AbortSignal.timeout(3000);
      try {
        const response = await send(endpoint, {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          body,
          redirect: 'error',
          signal,
        });
        if (response.ok) {
          await response.body?.cancel();
          return null;
        }
        const code = await errorCode(response);
        if (signal.aborted) {
          if (!retry) continue;
          return 'timeout';
        }
        if (!retry && (response.status === 429 || response.status >= 500)) continue;
        return code;
      } catch (error) {
        const timeout = signal.aborted || (error instanceof Error && error.name === 'TimeoutError');
        if (!retry && timeout) continue;
        return timeout ? 'timeout' : 'network';
      }
    }
    return 'network';
  };

  const outcomes = await Promise.all(plan.phones.map(sendTo));
  const failures = outcomes.filter((code): code is string => code !== null);
  const okCount = outcomes.length - failures.length;
  return {
    status: !failures.length ? 'sent' : okCount ? 'partial' : 'failed',
    mode: plan.initial.mode,
    recipients: outcomes.length,
    okCount,
    errorCodes: [...new Set(failures)].slice(0, 5),
  };
}
