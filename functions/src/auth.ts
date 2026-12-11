import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function matchesToken(token: unknown, current: string, next: string): boolean {
  if (typeof token !== 'string' || !token) return false;

  // Both comparisons always run on fixed-length digests, including unset slots.
  const provided = digest(token);
  const matchesCurrent = timingSafeEqual(provided, digest(current));
  const matchesNext = timingSafeEqual(provided, digest(next));
  return (matchesCurrent && current !== '') || (matchesNext && next !== '');
}
