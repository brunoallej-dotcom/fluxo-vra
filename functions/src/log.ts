import type { TokenSlot } from './auth.js';
import type { Rejection } from './handler.js';
import type { NotifyMode, NotifyStatus } from './notify.js';
import { isRecord } from './payload.js';

export type LeadLog = (
  | { result: `rejected:${Rejection | 'write'}`; code?: string }
  | { result: 'duplicate'; leadId: string; formId: string }
  | {
    result: 'created'; leadId: string; formId: string;
    mode: NotifyMode | null; recipients: number; okCount: number; code?: string;
  }
) & { tokenSlot?: TokenSlot };

export function withTokenSlot(entry: LeadLog, slot?: TokenSlot): LeadLog {
  return slot ? { ...entry, tokenSlot: slot } : entry;
}

const firestoreCodes = new Set([
  'cancelled', 'unknown', 'invalid-argument', 'deadline-exceeded', 'not-found', 'already-exists',
  'permission-denied', 'resource-exhausted', 'failed-precondition', 'aborted', 'out-of-range',
  'unimplemented', 'internal', 'unavailable', 'data-loss', 'unauthenticated', 'invalid_config',
]);

export function logCode(error: unknown): string {
  const code = isRecord(error) ? error.code : undefined;
  if (typeof code === 'number' && Number.isInteger(code) && code >= 1 && code <= 16) return String(code);
  return typeof code === 'string' && firestoreCodes.has(code) ? code : 'unknown';
}

export function notificationCode(status: NotifyStatus, codes: readonly string[]): string | undefined {
  if (status === 'no_recipients') return 'no_recipients';
  return codes[0];
}
