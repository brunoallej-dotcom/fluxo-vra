import { matchingTokenSlot, type TokenSlot } from './auth.js';
import { isSubmissionId, parsePayload, type BrformsPayload } from './payload.js';

export const maxBodyBytes = 16 * 1024;

export interface BrformsRequest {
  method: string;
  path: string;
  query: { token?: unknown };
  // The Node adapter reads only after authentication and returns null on overflow.
  rawBody: Buffer | (() => Promise<Buffer | null>);
}

export type Rejection = 'route' | 'token' | 'body_size' | 'payload' | 'form' | 'submission_id';
export type BrformsStatus = 204 | 400 | 404 | 413 | 503;

export interface BrformsDeps {
  currentToken: () => string;
  nextToken: () => string;
  allowedFormIds: () => readonly string[];
  ingest: (payload: BrformsPayload, tokenSlot: TokenSlot) => Promise<void>;
  onReject: (reason: Rejection, tokenSlot?: TokenSlot) => void;
  onFailure: (error: unknown, tokenSlot?: TokenSlot) => void;
}

export async function handleBrforms(req: BrformsRequest, deps: BrformsDeps): Promise<BrformsStatus> {
  let tokenSlot: TokenSlot | undefined;
  const reject = (status: BrformsStatus, reason: Rejection): BrformsStatus => {
    deps.onReject(reason, tokenSlot);
    return status;
  };
  try {
    if (req.method !== 'POST' || req.path !== '/brformsWebhook') return reject(404, 'route');
    tokenSlot = matchingTokenSlot(req.query.token, deps.currentToken(), deps.nextToken());
    if (!tokenSlot) return reject(404, 'token');
    const rawBody = typeof req.rawBody === 'function' ? await req.rawBody() : req.rawBody;
    if (!rawBody || rawBody.length > maxBodyBytes) return reject(413, 'body_size');

    const payload = parsePayload(rawBody);
    if (!payload) return reject(400, 'payload');
    if (!deps.allowedFormIds().includes(payload.form.id)) return reject(404, 'form');
    if (!isSubmissionId(payload.submission.id)) return reject(400, 'submission_id');

    await deps.ingest(payload, tokenSlot);
    return 204;
  } catch (error) {
    deps.onFailure(error, tokenSlot);
    return 503;
  }
}
