import { createHmac, type KeyObject } from 'node:crypto';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { buildLead, cleanText, type FieldMap, type QualifyRules } from './lead.js';
import { planNotification, type AlertConfig, type LeadOwner, type NotificationPlan, type NotifyResult } from './notify.js';
import type { BrformsPayload } from './payload.js';

const dayMs = 86_400_000;
const saoPaulo = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});

export function alertBuckets(date: Date) {
  const parts = saoPaulo.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const day = get('year') + '-' + get('month') + '-' + get('day');
  return { day: 'day_' + day, hour: 'hour_' + day + 'T' + get('hour') };
}

export interface IngestConfig {
  fields: FieldMap;
  qualification: QualifyRules;
  owners: readonly string[];
  storeFbclid: boolean;
  alerts: AlertConfig;
  contactHmacKey: KeyObject | null;
}

export interface CreatedLead {
  kind: 'created';
  id: string;
  owner: LeadOwner | null;
  plan: NotificationPlan;
  templateName: string;
  templateRevenueBand: string | null;
}

function counter(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function contactAlertId(phoneE164: string | null, email: string | null, key: KeyObject): string | null {
  if (!phoneE164 && !email) return null;
  const identity = phoneE164 ? 'phone:' + phoneE164 : 'email:' + email;
  return 'contact_v1_' + createHmac('sha256', key).update(identity).digest('hex');
}

export async function ingestLead(
  db: Firestore,
  payload: BrformsPayload,
  config: IngestConfig,
): Promise<CreatedLead | { kind: 'duplicate'; id: string }> {
  const { lead, templateName, templateRevenueBand } = buildLead(payload, config.fields, config.qualification);
  const key = config.contactHmacKey;
  const alerts: AlertConfig = key ? config.alerts : {
    ...config.alerts, recipients: new Map(), configurationError: 'invalid_config',
  };
  const id = 'brf_' + lead.submissionId;
  const doc = db.collection('fluxo_leads').doc(id);
  const meta = db.collection('fluxo_lead_meta');
  const rotationRef = meta.doc('rotation');
  const ownersQuery = db.collection('fluxo_users').where('active', '==', true).where('role', '==', 'ceo');

  return db.runTransaction(async tx => {
    const existing = await tx.get(doc);
    if (existing.exists) return { kind: 'duplicate', id };

    // The transaction's read time is server-provided. Firestore resolves receivedAt at commit.
    const now = existing.readTime.toMillis();
    const expiry = (days: number) => Timestamp.fromMillis(now + days * dayMs);
    const buckets = alertBuckets(existing.readTime.toDate());
    const [profiles, rotation] = await Promise.all([tx.get(ownersQuery), tx.get(rotationRef)]);
    const profilesById = new Map<string, LeadOwner>();
    for (const profile of profiles.docs) {
      const personId: unknown = profile.get('personId');
      const name: unknown = profile.get('name');
      if (typeof personId === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(personId)) {
        profilesById.set(personId, { personId, name: typeof name === 'string' ? name : '' });
      }
    }
    const owners = [...new Set(config.owners)]
      .map(personId => profilesById.get(personId))
      .filter((profile): profile is LeadOwner => profile !== undefined);
    const rotationKey = lead.formQualified ? 'qualifiedNext' : 'otherNext';
    const next = counter(rotation.get(rotationKey));
    const owner = owners[next % owners.length] ?? null;

    const dailyRef = meta.doc(buckets.day);
    const hourlyRef = meta.doc(buckets.hour);
    let dailyQualified = 0;
    let dailyAlerts = 0;
    let hourlyAlerts = 0;
    if (lead.formQualified) {
      const [daily, hourly] = await Promise.all([tx.get(dailyRef), tx.get(hourlyRef)]);
      dailyQualified = counter(daily.get('qualified')) + 1;
      dailyAlerts = counter(daily.get('alerts'));
      hourlyAlerts = counter(hourly.get('alerts'));
    }
    const counts = { dailyQualified, dailyAlerts, hourlyAlerts };
    let plan = planNotification(lead.formQualified, owner, owners, counts, alerts);
    const contactId = key && plan.phones.length ? contactAlertId(lead.contact.phoneE164, lead.contact.email, key) : null;
    if (contactId) {
      const contactRef = meta.doc(contactId);
      const reservation = await tx.get(contactRef);
      const expiresAt: unknown = reservation.get('expireAt');
      if (expiresAt instanceof Timestamp && expiresAt.toMillis() > now) {
        plan = { initial: { ...plan.initial, status: 'duplicate_contact', recipients: 0 }, phones: [] };
      } else {
        // Reserve with the lead so concurrent requests cannot both send.
        tx.set(contactRef, { expireAt: expiry(1) });
      }
    }

    if (owner) {
      tx.set(rotationRef, {
        qualifiedNext: counter(rotation.get('qualifiedNext')),
        otherNext: counter(rotation.get('otherNext')),
        [rotationKey]: next + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    const hasAlert = plan.phones.length > 0;
    if (lead.formQualified) {
      tx.set(dailyRef, { qualified: dailyQualified, alerts: dailyAlerts + Number(hasAlert), expireAt: expiry(7) });
    }
    if (hasAlert) tx.set(hourlyRef, { alerts: hourlyAlerts + 1, expireAt: expiry(7) });

    tx.create(doc, {
      ...lead,
      receivedAt: FieldValue.serverTimestamp(),
      retainUntil: expiry(365),
      assignedTo: owner?.personId ?? null,
      status: 'new',
      statusNote: '',
      statusUpdatedBy: null,
      statusUpdatedAt: null,
      notify: { ...plan.initial, at: FieldValue.serverTimestamp() },
    });
    const rawFbclid = payload.submission.optional.fbclid;
    if (config.storeFbclid && rawFbclid) {
      const fbclid = cleanText(rawFbclid, 500).trim();
      if (fbclid) {
        const clickTimeMs = lead.submittedAt?.getTime() ?? now;
        tx.create(db.collection('fluxo_lead_tracking').doc(id), {
          fbclid,
          fbc: 'fb.1.' + clickTimeMs + '.' + fbclid,
          expireAt: expiry(90),
        });
      }
    }
    return { kind: 'created', id, owner, plan, templateName, templateRevenueBand };
  });
}

export async function recordNotification(db: Firestore, id: string, result: NotifyResult): Promise<void> {
  await db.collection('fluxo_leads').doc(id).update({
    notify: { ...result, at: FieldValue.serverTimestamp() },
  });
}
