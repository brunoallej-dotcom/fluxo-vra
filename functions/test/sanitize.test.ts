import { expect, it } from 'vitest';
import { revenueRange } from '../src/sanitize.js';

it('collapses repeated spaces before applying the revenue parameter limit', () => {
  expect(revenueRange('R$ 40     mil')).toBe('R$ 40 mil');
  expect(revenueRange('R$ 40' + ' '.repeat(40) + 'mil')).toBe('R$ 40 mil');
});
