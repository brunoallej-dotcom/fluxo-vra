import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeEach } from 'vitest';

const projectId = 'demo-fluxo';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)) {
  throw new Error('Use the local Firestore emulator (demo-fluxo) for integration tests');
}

const app = initializeApp({ projectId }, 'lead-integration');
export const db = getFirestore(app);

beforeEach(async () => {
  const response = await fetch('http://' + host + '/emulator/v1/projects/' + projectId + '/databases/(default)/documents', {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Unable to clear the demo Firestore');
});

afterAll(async () => deleteApp(app));

export async function seedOwners() {
  const owners = ['OwnerA', 'OwnerB', 'OwnerC', 'OwnerD', 'Staff'];
  const batch = db.batch();
  for (const personId of owners) {
    batch.create(db.collection('fluxo_users').doc(personId), {
      personId, name: personId, role: personId === 'Staff' ? 'staff' : 'ceo', active: personId !== 'OwnerD',
    });
  }
  await batch.commit();
}
