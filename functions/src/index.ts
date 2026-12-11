import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { write } from 'firebase-functions/logger';
import { onRequest } from 'firebase-functions/v2/https';
import type { TokenSlot } from './auth.js';
import { allowedFormIds, boundSecrets, readIngestConfig, readWhatsAppConfig, tokenCurrent, tokenNext } from './config.js';
import { handleBrforms } from './handler.js';
import { ingestLead, recordNotification } from './ingest.js';
import { logCode, withTokenSlot, type LeadLog } from './log.js';
import { processSubmission } from './process.js';

initializeApp();

const log = (entry: LeadLog, tokenSlot?: TokenSlot) => write({
  severity: entry.result.startsWith('rejected:') || ('code' in entry && entry.code) ? 'WARNING' : 'INFO',
  ...withTokenSlot(entry, tokenSlot),
});

const outboundFetch: typeof fetch = (url, options) => {
  if (process.env.FUNCTIONS_EMULATOR === 'true') {
    throw new Error('Outbound WhatsApp disabled in the Functions emulator');
  }
  return fetch(url, options);
};

export const brformsWebhook = onRequest({
  region: 'southamerica-east1',
  maxInstances: 2,
  minInstances: 0,
  concurrency: 8,
  timeoutSeconds: 15,
  memory: '512MiB',
  serviceAccount: 'leads-ingest@fluxo-app-59174.iam.gserviceaccount.com',
  invoker: 'public',
  secrets: boundSecrets,
}, async (req, res) => {
  const status = await handleBrforms({
    method: req.method,
    // Both the Functions gateway and the emulator mount the function at its own URL.
    path: req.path === '/' ? '/brformsWebhook' : '',
    query: req.query,
    rawBody: req.rawBody ?? Buffer.alloc(0),
  }, {
    currentToken: () => tokenCurrent.value(),
    nextToken: () => tokenNext.value(),
    allowedFormIds,
    ingest: async (payload, tokenSlot) => {
      const db = getFirestore();
      const config = readIngestConfig();
      await processSubmission(payload, {
        reserve: submission => ingestLead(db, submission, config),
        record: (id, result) => recordNotification(db, id, result),
        whatsapp: readWhatsAppConfig,
        send: outboundFetch,
        log: entry => log(entry, tokenSlot),
      });
    },
    onReject: (reason, tokenSlot) => log({ result: `rejected:${reason}` }, tokenSlot),
    onFailure: (error, tokenSlot) => log({ result: 'rejected:write', code: logCode(error) }, tokenSlot),
  });

  res.set({
    'Cache-Control': 'no-store',
    'Strict-Transport-Security': 'max-age=63072000',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  }).status(status).end();
});
