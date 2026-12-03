import type { Page } from '@playwright/test';
import { PROJECT_ID, readStoredDoc } from './emulator.ts';

export const SOCIAL_TEST_IDS = [
  'nav-social', 'nav-sm-approval', 'sm-approval-badge', 'sm-tab-production', 'sm-tab-calendar',
  'sm-new', 'sm-filter-brand', 'sm-filter-owner', 'sm-search', 'sm-copy-brand-request', 'sm-board',
  'sm-col-script', 'sm-col-production', 'sm-col-editing', 'sm-col-review', 'sm-col-approved',
  'sm-col-scheduled', 'sm-col-published', 'sm-card', 'sm-badge-changes', 'sm-badge-waiting', 'sm-due',
  'sm-calendar', 'sm-cal-prev', 'sm-cal-next', 'sm-cal-today', 'sm-cal-day', 'sm-cal-post', 'sm-cal-week-empty',
  'sm-modal', 'sm-title', 'sm-brand', 'sm-networks', 'sm-format', 'sm-publish-date', 'sm-publish-time',
  'sm-owner', 'sm-stage', 'sm-script', 'sm-caption', 'sm-file-url', 'sm-material-what', 'sm-material-date',
  'sm-material-add', 'sm-material', 'sm-material-received', 'sm-material-remove', 'sm-save', 'sm-delete',
  'sm-send-review', 'sm-copy-request', 'sm-approve', 'sm-request-changes', 'sm-error', 'sm-review-status',
  'sm-timeline', 'sm-queue', 'sm-queue-item', 'sm-queue-approve', 'sm-queue-changes',
  'sm-changes-modal', 'sm-changes-comment', 'sm-changes-confirm', 'sm-changes-error',
] as const;
export type SocialTestId = (typeof SOCIAL_TEST_IDS)[number];
export const sm = (page: Page, id: SocialTestId) => page.getByTestId(id);
export interface Post { id: string; title: string; brand: string; stage: string; revision: number; stageChangedAt: string; materials: Array<{ what: string; receivedAt: string | null }>; }
export interface Review { postId: string; status: string; revision: number; decidedBy: string; comment: string; }
export interface Stored<T> { id: string; data: T; updatedBy: string | null }
type SocialCollection = 'fluxo_sm_posts' | 'fluxo_sm_reviews';
export async function readSocial<T>(name: SocialCollection, id: string): Promise<Stored<T> | null> {
  const doc = await readStoredDoc(`${name}/${encodeURIComponent(id)}`);
  return doc ? { id, data: JSON.parse(doc.data) as T, updatedBy: doc.updatedBy } : null;
}
export async function listSocial<T>(name: SocialCollection): Promise<Stored<T>[]> {
  const origin = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
  const url = `${origin}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${name}`;
  const result: Stored<T>[] = []; let token = '';
  do {
    const response = await fetch(`${url}?pageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`, { headers: { Authorization: 'Bearer owner' } });
    if (!response.ok) throw new Error(`listar ${name}: HTTP ${response.status} ${await response.text()}`);
    const body = await response.json() as { documents?: Array<{ name: string; fields: { data: { stringValue: string }; updatedBy?: { stringValue: string } } }>; nextPageToken?: string };
    for (const doc of body.documents ?? []) result.push({ id: decodeURIComponent(doc.name.split('/').pop()!), data: JSON.parse(doc.fields.data.stringValue) as T, updatedBy: doc.fields.updatedBy?.stringValue ?? null });
    token = body.nextPageToken ?? '';
  } while (token);
  return result;
}
export function localDate(offset = 0): string {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const ddmm = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
