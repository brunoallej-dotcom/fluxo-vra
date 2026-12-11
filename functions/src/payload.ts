const optionalKeys = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  'fbclid', 'gclid', 'referrer', 'landing_url', 'country',
] as const;

type OptionalKey = typeof optionalKeys[number];

export interface BrformsPayload {
  events: string[];
  form: { id: string; title: string };
  submission: {
    id: string;
    createdAt: string;
    answers: { question: string; answer: string }[];
    optional: Partial<Record<OptionalKey, string | null>>;
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isSubmissionId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

export function parsePayload(rawBody: Buffer): BrformsPayload | null {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;

  const { events, form, submission } = value;
  if (!Array.isArray(events) || events.length > 10 ||
      !events.every((event): event is string => typeof event === 'string' && event.length <= 64) ||
      !isRecord(form) || typeof form.id !== 'string' || form.id.length > 120 ||
      typeof form.title !== 'string' || form.title.length > 120 ||
      !isRecord(submission) || typeof submission.id !== 'string' ||
      typeof submission.created_at !== 'string' || !isRecord(submission.answers)) return null;

  const answers: BrformsPayload['submission']['answers'] = [];
  for (const [question, answer] of Object.entries(submission.answers)) {
    if (answer === null || typeof answer === 'string' || typeof answer === 'number' || typeof answer === 'boolean') {
      answers.push({ question, answer: String(answer ?? '') });
    } else if (Array.isArray(answer) && answer.every(item => item === null || typeof item === 'string')) {
      answers.push({ question, answer: answer.filter(item => item !== null).join(', ') });
    } else {
      return null;
    }
  }
  const optional: BrformsPayload['submission']['optional'] = {};
  for (const key of optionalKeys) {
    const field = submission[key];
    if (field === undefined) continue;
    if (field !== null && typeof field !== 'string') return null;
    optional[key] = field;
  }

  return {
    events,
    form: { id: form.id, title: form.title },
    submission: { id: submission.id, createdAt: submission.created_at, answers, optional },
  };
}
