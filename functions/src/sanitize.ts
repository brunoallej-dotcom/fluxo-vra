export function firstName(value: string): string {
  return value.normalize('NFC').match(/^[\p{L}'’-]{1,30}/u)?.[0] ?? 'Sem nome';
}

export function revenueRange(value: string | null): string {
  const safe = (value ?? '').normalize('NFC')
    .replace(/[^\p{L}\p{Nd} $,+–-]/gu, '').replace(/ {2,}/g, ' ').trim();
  return [...safe].slice(0, 40).join('').trimEnd() || 'não informada';
}
