import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { purgeExpired } from './purge.js';

async function main() {
  const flag = process.argv[2];
  if (flag && flag !== '--dry-run') throw new Error('Usage: cli [--dry-run]');
  const dryRun = flag === '--dry-run';
  const deleted = await purgeExpired(getFirestore(initializeApp()), new Date(), { dryRun });
  console.log(JSON.stringify({ event: 'cleanup_complete', dryRun, expired: deleted }));
}

main().catch(() => {
  console.error(JSON.stringify({ event: 'cleanup_failed' }));
  process.exitCode = 1;
});
