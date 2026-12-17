import { Timestamp, type Firestore } from 'firebase-admin/firestore';

// Coleções e campo de validade (RLD-70, 71, 73). Nada fora desta lista é tocado.
const EXPIRY_FIELDS = {
  fluxo_leads: 'retainUntil',
  fluxo_lead_tracking: 'expireAt',
  fluxo_lead_meta: 'expireAt',
} as const;

export type PurgeResult = Record<keyof typeof EXPIRY_FIELDS, number>;

// A comparação com Timestamp só casa campos do tipo data: documento sem o campo nunca entra.
export async function purgeExpired(db: Firestore, now: Date, opts: { dryRun?: boolean } = {}): Promise<PurgeResult> {
  const result: PurgeResult = { fluxo_leads: 0, fluxo_lead_tracking: 0, fluxo_lead_meta: 0 };
  for (const [collection, field] of Object.entries(EXPIRY_FIELDS) as [keyof PurgeResult, string][]) {
    const expired = db.collection(collection).where(field, '<=', Timestamp.fromDate(now));
    if (opts.dryRun) {
      result[collection] = (await expired.count().get()).data().count;
      continue;
    }
    while (true) {
      const page = await expired.limit(300).get();
      if (page.empty) break;
      const batch = db.batch();
      for (const doc of page.docs) batch.delete(doc.ref);
      await batch.commit();
      result[collection] += page.size;
    }
  }
  return result;
}
