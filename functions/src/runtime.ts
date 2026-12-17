import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { allowedFormIds, readIngestConfig, readWhatsAppConfig, tokenCurrent, tokenNext } from './config.js';
import type { BrformsDeps } from './handler.js';
import { ingestLead, recordNotification } from './ingest.js';
import { logCode, withTokenSlot, type LeadLog } from './log.js';
import { processSubmission } from './process.js';

export const responseHeaders = {
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=63072000',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

const outboundFetch: typeof fetch = (url, options) => {
  if (process.env.FUNCTIONS_EMULATOR === 'true') {
    throw new Error('Outbound WhatsApp disabled in the Functions emulator');
  }
  return fetch(url, options);
};

export function brformsDependencies(log: (entry: LeadLog) => void, firestore: () => Firestore = getFirestore): BrformsDeps {
  return {
    currentToken: () => tokenCurrent.value(),
    nextToken: () => tokenNext.value(),
    allowedFormIds,
    ingest: async (payload, tokenSlot) => {
      const db = firestore();
      const config = readIngestConfig();
      await processSubmission(payload, {
        reserve: submission => ingestLead(db, submission, config),
        record: (id, result) => recordNotification(db, id, result),
        whatsapp: readWhatsAppConfig,
        send: outboundFetch,
        log: entry => log(withTokenSlot(entry, tokenSlot)),
      });
    },
    onReject: (reason, tokenSlot) => log(withTokenSlot({ result: `rejected:${reason}` }, tokenSlot)),
    onFailure: (error, tokenSlot) => log(withTokenSlot({ result: 'rejected:write', code: logCode(error) }, tokenSlot)),
  };
}
