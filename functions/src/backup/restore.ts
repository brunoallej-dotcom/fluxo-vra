import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Timestamp, GeoPoint, type Firestore } from 'firebase-admin/firestore';

type Row = { id: string; data: Record<string, unknown> };
export type RestoreResult = Record<string, { created: number; skipped: number }>;

const ALREADY_EXISTS = 6;

// Fora do emulador, exige que o operador repita o nome do projeto de destino.
export function assertTarget(env: NodeJS.ProcessEnv) {
  const project = env.GCLOUD_PROJECT;
  if (!project) throw new Error('GCLOUD_PROJECT required');
  if (!env.FIRESTORE_EMULATOR_HOST && env.RESTORE_CONFIRM_PROJECT !== project) throw new Error('RESTORE_CONFIRM_PROJECT must match GCLOUD_PROJECT');
}

function decode(db: Firestore, value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => decode(db, item));
  if (value === null || typeof value !== 'object') return value;
  const tagged = value as { __type?: unknown; value?: unknown; seconds?: unknown; nanoseconds?: unknown };
  if (tagged.__type === 'timestamp') return new Timestamp(Number(tagged.seconds), Number(tagged.nanoseconds));
  if (tagged.__type === 'geopoint') {
    const [latitude, longitude] = String(tagged.value).split(',').map(Number);
    return new GeoPoint(latitude!, longitude!);
  }
  if (tagged.__type === 'reference') return db.doc(String(tagged.value));
  if (tagged.__type === 'bytes') return Buffer.from(String(tagged.value), 'base64');
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(db, item)]));
}

// Lê e confere tudo antes de gravar qualquer documento.
async function readBackup(folder: string) {
  const manifest = JSON.parse(await readFile(join(folder, 'MANIFEST.json'), 'utf8')) as { collections: Record<string, number> };
  const backup: [string, Row[]][] = [];
  for (const [collection, expected] of Object.entries(manifest.collections)) {
    if (!collection || collection === '.' || collection === '..' || /[/\\]/.test(collection)) throw new Error('Invalid collection in manifest');
    const text = await readFile(join(folder, `${collection}.jsonl`), 'utf8');
    const rows = text.split('\n').filter(Boolean).map(line => JSON.parse(line) as Row);
    if (rows.length !== expected) throw new Error(`${collection} does not match the manifest`);
    if (rows.some(row => typeof row.id !== 'string' || !row.id || row.id.includes('/') || !row.data || typeof row.data !== 'object')) throw new Error(`Invalid document in ${collection}`);
    backup.push([collection, rows]);
  }
  return backup;
}

// Só cria o que falta: documento que já existe nunca é sobrescrito.
export async function restoreBackup(db: Firestore, folder: string, opts: { dryRun?: boolean } = {}): Promise<RestoreResult> {
  const backup = await readBackup(folder);
  const result: RestoreResult = {};
  for (const [collection, rows] of backup) {
    const count = result[collection] = { created: 0, skipped: 0 };
    if (opts.dryRun) continue;
    for (const row of rows) {
      try {
        await db.collection(collection).doc(row.id).create(decode(db, row.data) as Record<string, unknown>);
        count.created++;
      } catch (error) {
        if ((error as { code?: unknown }).code !== ALREADY_EXISTS) throw error;
        count.skipped++;
      }
    }
  }
  return result;
}
