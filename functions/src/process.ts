import type { CreatedLead } from './ingest.js';
import type { LeadLog } from './log.js';
import { logCode, notificationCode } from './log.js';
import { sendNotifications, type NotifyResult, type WhatsAppConfig } from './notify.js';
import type { BrformsPayload } from './payload.js';

interface ProcessDeps {
  reserve: (payload: BrformsPayload) => Promise<CreatedLead | { kind: 'duplicate'; id: string }>;
  record: (id: string, result: NotifyResult) => Promise<void>;
  whatsapp: () => WhatsAppConfig;
  send: typeof fetch;
  log: (entry: LeadLog) => void;
}

export async function processSubmission(payload: BrformsPayload, deps: ProcessDeps): Promise<void> {
  const reservation = await deps.reserve(payload);
  const ids = { leadId: reservation.id, formId: payload.form.id };
  if (reservation.kind === 'duplicate') {
    deps.log({ result: 'duplicate', ...ids });
    return;
  }

  const { plan, owner, templateName, templateRevenueBand } = reservation;
  let result = plan.initial;
  let recordErrorCode: string | undefined;
  if (plan.phones.length) {
    result = await sendNotifications(plan, {
      id: reservation.id, name: templateName, revenueBand: templateRevenueBand, ownerName: owner?.name ?? '',
    }, deps.whatsapp(), deps.send);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await deps.record(reservation.id, result);
        break;
      } catch (error) {
        recordErrorCode = logCode(error);
      }
    }
  }
  const code = recordErrorCode ?? plan.configurationError ?? notificationCode(result.status, result.errorCodes);
  deps.log({
    result: 'created', ...ids, mode: result.mode, recipients: result.recipients, okCount: result.okCount,
    ...(code ? { code } : {}),
  });
}
