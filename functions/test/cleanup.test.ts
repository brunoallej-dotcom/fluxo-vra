import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from './firestore.fixture.js';
import { purgeExpired } from '../src/cleanup/purge.js';

const now = new Date('2027-12-20T12:00:00.000Z');
const past = Timestamp.fromDate(new Date('2027-12-19T12:00:00.000Z'));
const future = Timestamp.fromDate(new Date('2027-12-21T12:00:00.000Z'));

async function seed() {
  const batch = db.batch();
  const docs: [string, Record<string, unknown>][] = [
    ['fluxo_leads/old', { retainUntil: past }],
    ['fluxo_leads/new', { retainUntil: future }],
    ['fluxo_leads/nofield', { name: 'x' }],
    ['fluxo_leads/text', { retainUntil: '2000-01-01' }],
    ['fluxo_lead_tracking/old', { expireAt: past }],
    ['fluxo_lead_meta/day_old', { expireAt: past }],
    ['fluxo_lead_meta/rotation', { next: 1 }],
    ['fluxo_deals/card', { expireAt: past, retainUntil: past }],
  ];
  for (const [path, data] of docs) batch.set(db.doc(path), data);
  await batch.commit();
}
const paths = async () => {
  const found: string[] = [];
  for (const name of ['fluxo_leads', 'fluxo_lead_tracking', 'fluxo_lead_meta', 'fluxo_deals']) {
    for (const doc of (await db.collection(name).get()).docs) found.push(doc.ref.path);
  }
  return found.sort();
};

describe('cleanup', () => {
  it('deletes only documents whose expiry date has passed', async () => {
    await seed();
    expect(await purgeExpired(db, now)).toEqual({ fluxo_leads: 1, fluxo_lead_tracking: 1, fluxo_lead_meta: 1 });
    expect(await paths()).toEqual(['fluxo_deals/card', 'fluxo_lead_meta/rotation', 'fluxo_leads/new', 'fluxo_leads/nofield', 'fluxo_leads/text']);
  });

  it('only counts on a dry run', async () => {
    await seed();
    const before = await paths();
    expect(await purgeExpired(db, now, { dryRun: true })).toEqual({ fluxo_leads: 1, fluxo_lead_tracking: 1, fluxo_lead_meta: 1 });
    expect(await paths()).toEqual(before);
  });

  it('goes through more than one page', async () => {
    let batch = db.batch();
    for (let i = 0; i < 305; i++) batch.set(db.doc(`fluxo_leads/d${i}`), { retainUntil: past });
    await batch.commit();
    expect((await purgeExpired(db, now)).fluxo_leads).toBe(305);
    expect((await db.collection('fluxo_leads').get()).size).toBe(0);
  });
});
