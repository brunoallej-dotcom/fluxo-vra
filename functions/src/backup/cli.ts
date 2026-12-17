import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { exportCollections } from './export.js';
import { pruneOld } from './retention.js';

async function main() {
  const outDir = process.env.BACKUP_DIR;
  if (!outDir) throw new Error('BACKUP_DIR required');
  const rawDays = process.env.BACKUP_KEEP_DAYS || '14';
  if (!/^\d+$/.test(rawDays)) throw new Error('Invalid retention');
  const keepDays = Number(rawDays);
  const collections = process.env.BACKUP_COLLECTIONS?.trim() ? process.env.BACKUP_COLLECTIONS.split(',').map(s => s.trim()) : undefined;
  const app = initializeApp();
  const now = new Date();
  const manifest = await exportCollections(getFirestore(app), outDir, { ...(collections ? { collections } : {}), now: () => now });
  const deleted = await pruneOld(outDir, keepDays, now);
  console.log(JSON.stringify({ event: 'backup_complete', collections: manifest.collections, deleted: deleted.length }));
}

main().catch(() => {
  console.error(JSON.stringify({ event: 'backup_failed' }));
  process.exitCode = 1;
});
