import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { assertTarget, restoreBackup } from './restore.js';

async function main() {
  const [folder, flag] = process.argv.slice(2);
  if (!folder || (flag && flag !== '--dry-run')) throw new Error('Usage: restore-cli <backup folder> [--dry-run]');
  assertTarget(process.env);
  const app = initializeApp({ projectId: process.env.GCLOUD_PROJECT! });
  const collections = await restoreBackup(getFirestore(app), folder, { dryRun: flag === '--dry-run' });
  console.log(JSON.stringify({ event: 'restore_complete', dryRun: flag === '--dry-run', collections }));
}

main().catch(() => {
  console.error(JSON.stringify({ event: 'restore_failed' }));
  process.exitCode = 1;
});
