import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { handleBrforms, type BrformsRequest } from '../src/handler.js';

const sample = JSON.parse(readFileSync(new URL('../../tests/fixtures/brforms/sample.json', import.meta.url), 'utf8'));
const current = 'synthetic-current-test-token'.padEnd(43, 'a');
const next = 'synthetic-next-test-token'.padEnd(43, 'b');

function setup(request: Partial<BrformsRequest> = {}, payload = sample) {
  const ingest = vi.fn();
  const req = {
    method: 'POST', path: '/brformsWebhook', query: { token: current },
    rawBody: Buffer.from(JSON.stringify(payload)), ...request,
  };
  const deps = {
    currentToken: () => current,
    nextToken: () => next,
    allowedFormIds: () => [sample.form.id],
    ingest,
    onReject: vi.fn(),
    onFailure: vi.fn(),
  };
  return { req, deps, ingest };
}

it('LF01 rejects wrong, missing, empty and ambiguous tokens', async () => {
  for (const token of ['wrong', undefined, '', [current, next]]) {
    const { req, deps, ingest } = setup({ query: { token } });
    expect(await handleBrforms(req, { ...deps, nextToken: () => '' })).toBe(404);
    expect(ingest).not.toHaveBeenCalled();
  }
});

it.each(['', 'x'.repeat(42)])('LF01 rejects an unusable NEXT slot and still accepts CURRENT', async unusable => {
  const { req, deps, ingest } = setup({ query: { token: unusable } });
  const slots = { ...deps, nextToken: () => unusable };
  expect(await handleBrforms(req, slots)).toBe(404);
  expect(ingest).not.toHaveBeenCalled();
  expect(await handleBrforms({ ...req, query: { token: current } }, slots)).toBe(204);
  expect(ingest).toHaveBeenCalledOnce();
});

it('LF02 accepts the next slot', async () => {
  const { req, deps, ingest } = setup({ query: { token: next } });
  expect(await handleBrforms(req, deps)).toBe(204);
  expect(ingest).toHaveBeenCalledOnce();
});

it('LF03 rejects other methods and paths', async () => {
  for (const request of [{ method: 'GET' }, { path: '/other' }]) {
    const { req, deps, ingest } = setup(request);
    expect(await handleBrforms(req, deps)).toBe(404);
    expect(ingest).not.toHaveBeenCalled();
  }
});

it('LF04 rejects 17 KiB before attempting JSON parsing', async () => {
  const { req, deps, ingest } = setup({ rawBody: Buffer.alloc(17 * 1024) });
  expect(await handleBrforms(req, deps)).toBe(413);
  expect(ingest).not.toHaveBeenCalled();
});

it('LF05 rejects invalid JSON and invalid payload shapes', async () => {
  for (const raw of ['{', '{"events":[],"form":{"id":"form","title":"Test"}}',
    JSON.stringify({ ...sample, submission: { ...sample.submission, answers: { q: { unexpected: true } } } })]) {
    const { req, deps, ingest } = setup({ rawBody: Buffer.from(raw) });
    expect(await handleBrforms(req, deps)).toBe(400);
    expect(ingest).not.toHaveBeenCalled();
  }
});

it('LF05 accepts scalar answer values and ignores null entries in lists', async () => {
  const answers = { empty: null, count: 3, optedIn: false, multiple: [null, 'A', null, 'B'], blankList: [null] };
  const { req, deps, ingest } = setup({}, { ...sample, submission: { ...sample.submission, answers } });

  expect(await handleBrforms(req, deps)).toBe(204);
  expect(ingest).toHaveBeenCalledWith(expect.objectContaining({
    submission: expect.objectContaining({
      answers: [
        { question: 'empty', answer: '' },
        { question: 'count', answer: '3' },
        { question: 'optedIn', answer: 'false' },
        { question: 'multiple', answer: 'A, B' },
        { question: 'blankList', answer: '' },
      ],
    }),
  }), 'current');
});

it('LF05 still rejects a list that contains a numeric answer', async () => {
  const { req, deps, ingest } = setup({}, {
    ...sample, submission: { ...sample.submission, answers: { q: [3] } },
  });

  expect(await handleBrforms(req, deps)).toBe(400);
  expect(ingest).not.toHaveBeenCalled();
});

it('LF06 rejects a form outside the allowlist', async () => {
  const { req, deps, ingest } = setup({}, { ...sample, form: { ...sample.form, id: 'other' } });
  expect(await handleBrforms(req, deps)).toBe(404);
  expect(ingest).not.toHaveBeenCalled();
});

it('LF16 rejects unsafe submission IDs at the handler boundary', async () => {
  for (const id of ['../fluxo_users/x', 'a/b', '%2F', 'a'.repeat(65), '']) {
    const { req, deps, ingest } = setup({}, { ...sample, submission: { ...sample.submission, id } });
    expect(await handleBrforms(req, deps)).toBe(400);
    expect(ingest).not.toHaveBeenCalled();
  }
});
