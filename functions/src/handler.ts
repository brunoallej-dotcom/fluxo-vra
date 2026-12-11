import { matchesToken } from './auth.js';
import { isSubmissionId, parsePayload, type BrformsPayload } from './payload.js';

export interface BrformsRequest {
  method: string;
  path: string;
  query: { token?: unknown };
  rawBody: Buffer;
}

export type Rejection = 'route' | 'token' | 'body_size' | 'payload' | 'form' | 'submission_id';
export type BrformsStatus = 204 | 400 | 404 | 413 | 503;

export interface BrformsDeps {
  currentToken: () => string;
  nextToken: () => string;
  allowedFormIds: () => readonly string[];
  ingest: (payload: BrformsPayload) => Promise<void>;
  onReject: (reason: Rejection) => void;
  onFailure: (error: unknown) => void;
}

export async function handleBrforms(req: BrformsRequest, deps: BrformsDeps): Promise<BrformsStatus> {
  const reject = (status: BrformsStatus, reason: Rejection): BrformsStatus => {
    deps.onReject(reason);
    return status;
  };
  try {
    if (req.method !== 'POST' || req.path !== '/brformsWebhook') return reject(404, 'route');
    if (!matchesToken(req.query.token, deps.currentToken(), deps.nextToken())) return reject(404, 'token');
    if (req.rawBody.length > 16 * 1024) return reject(413, 'body_size');

    const payload = parsePayload(req.rawBody);
    if (!payload) return reject(400, 'payload');
    if (!deps.allowedFormIds().includes(payload.form.id)) return reject(404, 'form');
    if (!isSubmissionId(payload.submission.id)) return reject(400, 'submission_id');

    await deps.ingest(payload);
    return 204;
  } catch (error) {
    deps.onFailure(error);
    return 503;
  }
}
