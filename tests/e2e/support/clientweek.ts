import type { Page } from '@playwright/test';
import { PROJECT_ID, SEED_UPDATED_AT, SEED_UPDATED_BY, readStoredDoc } from './emulator.ts';

export const CLIENT_WEEK_TEST_IDS = [
  'nav-clientweek', 'cw-week-prev', 'cw-week-next', 'cw-week-today', 'cw-week-label', 'cw-week-loading',
  'cw-add-client', 'cw-empty', 'cw-board', 'cw-row', 'cw-row-progress', 'cw-row-late',
  'cw-row-numbers', 'cw-row-summary', 'cw-detail', 'cw-back', 'cw-tab-week', 'cw-tab-month',
  'cw-tab-profile', 'cw-check', 'cw-goal-card', 'cw-cost', 'cw-edit-numbers', 'cw-copy-ai',
  'cw-month', 'cw-month-table', 'cw-month-row', 'cw-month-total', 'cw-profile-view', 'cw-edit-profile',
  'cw-numbers-modal', 'cw-numbers-goal', 'cw-f-testDone', 'cw-f-testResult', 'cw-f-newCreatives',
  'cw-f-bestCreative', 'cw-f-clientRequest', 'cw-f-clientAction', 'cw-f-result', 'cw-f-investment',
  'cw-f-note', 'cw-numbers-save', 'cw-numbers-error', 'cw-profile-modal', 'cw-profile-client',
  'cw-profile-goal', 'cw-goal-enabled', 'cw-p-challenge', 'cw-p-campaigns', 'cw-p-tracking',
  'cw-p-strategies', 'cw-profile-save', 'cw-profile-stop', 'cw-profile-error', 'cw-exclude',
] as const;
export type ClientWeekTestId = (typeof CLIENT_WEEK_TEST_IDS)[number];
export const cw = (page: Page, id: ClientWeekTestId) => page.getByTestId(id);
type Collection = 'fluxo_cw_profiles' | 'fluxo_cw_weeks';
export interface Stored<T> { id: string; data: T; updatedBy: string | null }
export interface Profile { clientId: string; active: boolean; goals: Array<{ goalId: string; enabled: boolean; challenge: string; campaigns: string; tracking: string; strategies: string }>; startedAt: string | null; createdBy: string }
export interface Entry { goalId: string; testDone: string; testResult: string; newCreatives: number | null; bestCreative: string; clientRequest: string; clientAction: string; result: number | null; investment: number | null; note: string }
export interface Week { id: string; clientId: string; weekStart: string; entries: Entry[]; checklistDone: string[] }
function profileUrl(id: string): string {
  const origin = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
  return `${origin}/v1/projects/${PROJECT_ID}/databases/(default)/documents/fluxo_cw_profiles/${encodeURIComponent(id)}`;
}
export async function readProfileActive(id: string): Promise<boolean | undefined> {
  const response = await fetch(profileUrl(id), { headers: { Authorization: 'Bearer owner' } });
  if (!response.ok) throw new Error(`ler ficha: HTTP ${response.status} ${await response.text()}`);
  const body = await response.json() as { fields?: { active?: { booleanValue?: boolean } } };
  return body.fields?.active?.booleanValue;
}
export async function seedProfileWithActive(id: string, value: Profile, active: boolean): Promise<void> {
  const fields = {
    data: { stringValue: JSON.stringify(value) },
    updatedBy: { stringValue: SEED_UPDATED_BY },
    updatedAt: { timestampValue: SEED_UPDATED_AT },
    active: { booleanValue: active },
  };
  const response = await fetch(profileUrl(id), { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!response.ok) throw new Error(`semear ficha: HTTP ${response.status} ${await response.text()}`);
}
export async function readCw<T>(name: Collection, id: string): Promise<Stored<T> | null> {
  const item = await readStoredDoc(`${name}/${encodeURIComponent(id)}`);
  return item ? { id, data: JSON.parse(item.data) as T, updatedBy: item.updatedBy } : null;
}
export async function listCw<T>(name: Collection): Promise<Stored<T>[]> {
  const origin = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
  const url = `${origin}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${name}`;
  const result: Stored<T>[] = []; let token = '';
  do {
    const response = await fetch(`${url}?pageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`, { headers: { Authorization: 'Bearer owner' } });
    if (!response.ok) throw new Error(`listar ${name}: HTTP ${response.status} ${await response.text()}`);
    const body = await response.json() as { documents?: Array<{ name: string; fields: { data: { stringValue: string }; updatedBy?: { stringValue: string } } }>; nextPageToken?: string };
    for (const item of body.documents ?? []) result.push({ id: decodeURIComponent(item.name.split('/').pop()!), data: JSON.parse(item.fields.data.stringValue) as T, updatedBy: item.fields.updatedBy?.stringValue ?? null });
    token = body.nextPageToken ?? '';
  } while (token);
  return result;
}
