import { initializeApp } from 'firebase-admin/app';
import { write } from 'firebase-functions/logger';
import { onRequest } from 'firebase-functions/v2/https';
import { boundSecrets } from './config.js';
import { handleBrforms } from './handler.js';
import { brformsDependencies, responseHeaders } from './runtime.js';

initializeApp();

const deps = brformsDependencies(entry => write({
  severity: entry.result.startsWith('rejected:') || ('code' in entry && entry.code) ? 'WARNING' : 'INFO',
  ...entry,
}));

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
  }, deps);

  res.set(responseHeaders).status(status).end();
});
