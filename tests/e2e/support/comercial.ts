import type { Page } from '@playwright/test';
import { PROJECT_ID, readStoredDoc } from './emulator.ts';

export const COMMERCIAL_TEST_IDS = [
  'nav-comercial', 'cm-board', 'cm-col-lead', 'cm-col-qualify', 'cm-col-meeting',
  'cm-col-proposal', 'cm-col-negotiation', 'cm-col-won', 'cm-col-lost', 'cm-card',
  'cm-new', 'cm-search', 'cm-owner-filter', 'cm-summary-open', 'cm-summary-won',
  'cm-summary-lost', 'cm-modal', 'cm-company', 'cm-contact-name', 'cm-contact-info',
  'cm-value', 'cm-stage', 'cm-owner', 'cm-source', 'cm-next-step', 'cm-next-date',
  'cm-lost-reason', 'cm-notes', 'cm-save', 'cm-delete', 'cm-error',
] as const;
export type CommercialTestId = (typeof COMMERCIAL_TEST_IDS)[number];
export const cm = (page: Page, id: CommercialTestId) => page.getByTestId(id);

export interface Deal {
  clientId?: number | null;
  id: string; company: string; stage: string; createdBy: string;
  stageChangedAt: string; closedAt: string | null; lostReason: string;
}
export interface StoredDeal { id: string; data: Deal; updatedBy: string | null }

export async function readDeal(id: string): Promise<StoredDeal | null> {
  const doc = await readStoredDoc(`fluxo_deals/${encodeURIComponent(id)}`);
  return doc ? { id, data: JSON.parse(doc.data) as Deal, updatedBy: doc.updatedBy } : null;
}

export async function listDeals(): Promise<StoredDeal[]> {
  const origin = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
  const url = `${origin}/v1/projects/${PROJECT_ID}/databases/(default)/documents/fluxo_deals`;
  const deals: StoredDeal[] = [];
  let token = '';
  do {
    const res = await fetch(`${url}?pageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`, {
      headers: { Authorization: 'Bearer owner' },
    });
    if (!res.ok) throw new Error(`listar fluxo_deals: HTTP ${res.status} ${await res.text()}`);
    const body = await res.json() as { documents?: Array<{ name: string; fields: { data: { stringValue: string }; updatedBy?: { stringValue: string } } }>; nextPageToken?: string };
    for (const doc of body.documents ?? []) {
      deals.push({ id: decodeURIComponent(doc.name.split('/').pop()!), data: JSON.parse(doc.fields.data.stringValue) as Deal, updatedBy: doc.fields.updatedBy?.stringValue ?? null });
    }
    token = body.nextPageToken ?? '';
  } while (token);
  return deals;
}

export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const normalizeSpaces = (value: string): string => value.replace(/\s+/g, ' ').trim();
