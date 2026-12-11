import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { handleBrforms } from '../src/handler.js';
import type { CreatedLead } from '../src/ingest.js';
import { logCode, type LeadLog } from '../src/log.js';
import type { NotifyResult } from '../src/notify.js';
import { parsePayload } from '../src/payload.js';
import { processSubmission } from '../src/process.js';

const rawBody = readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url));
const payload = parsePayload(rawBody);
if (!payload) throw new Error('Invalid test fixture');

const current = 'synthetic-process-test-token'.padEnd(43, 'x');
const reservation: CreatedLead = {
  kind: 'created', id: 'brf_record', owner: { personId: 'Owner', name: 'Owner Example' },
  templateName: 'Lead Example', templateRevenueBand: 'R$ 40 mil',
  plan: {
    initial: { status: 'failed', mode: 'owner', recipients: 1, okCount: 0, errorCodes: [] },
    phones: ['55' + '11' + '90000' + '0000'],
  },
};

it.each([false, true])('retries the notification update once and acknowledges the lead (permanent: %s)', async permanent => {
  const error = Object.assign(new Error('Private write failure details'), { code: 'unavailable' });
  const record = vi.fn<(id: string, result: NotifyResult) => Promise<void>>().mockRejectedValueOnce(error);
  if (permanent) record.mockRejectedValueOnce(error);
  const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
  const logs: LeadLog[] = [];
  const log = (entry: LeadLog) => { logs.push(entry); };
  const reserve = vi.fn().mockResolvedValue(reservation);

  expect(await handleBrforms({
    method: 'POST', path: '/brformsWebhook', query: { token: current }, rawBody,
  }, {
    currentToken: () => current,
    nextToken: () => '',
    allowedFormIds: () => [payload.form.id],
    ingest: incoming => processSubmission(incoming, {
      reserve, record, send, log,
      whatsapp: () => ({
        accessToken: 'synthetic-record-test-token', graphVersion: 'v99.0',
        phoneNumberId: '123', templateName: 'novo_lead_qualificado',
      }),
    }),
    onReject: vi.fn(),
    onFailure: caught => log({ result: 'rejected:write', code: logCode(caught) }),
  })).toBe(204);

  expect(reserve).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
  const update = ['brf_record', { status: 'sent', mode: 'owner', recipients: 1, okCount: 1, errorCodes: [] }];
  expect(record.mock.calls).toEqual([update, update]);
  expect(logs).toEqual([{
    result: 'created', leadId: 'brf_record', formId: payload.form.id, code: 'unavailable',
    mode: 'owner', recipients: 1, okCount: 1,
  }]);
});
