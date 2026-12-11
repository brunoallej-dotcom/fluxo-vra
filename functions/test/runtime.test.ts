import { expect, it, vi } from 'vitest';
import { brformsWebhook } from '../src/index.js';

vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));

it('LF32 declares the D8 runtime sizing on the Firebase endpoint', () => {
  expect(brformsWebhook.__endpoint).toMatchObject({
    platform: 'gcfv2',
    minInstances: 0,
    maxInstances: 2,
    concurrency: 8,
    availableMemoryMb: 512,
    timeoutSeconds: 15,
  });
});
