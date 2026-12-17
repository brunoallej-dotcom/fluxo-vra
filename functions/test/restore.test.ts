import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GeoPoint, Timestamp } from 'firebase-admin/firestore';
import { db } from './firestore.fixture.js';
import { exportCollections } from '../src/backup/export.js';
import { assertTarget, restoreBackup } from '../src/backup/restore.js';

const now = () => new Date('2026-12-17T03:30:00.000Z');
let root = '';
afterEach(async () => { if (root) await rm(root, { recursive: true, force: true }); });

async function backupOfSample() {
  root = await mkdtemp(join(tmpdir(), 'fluxo-restore-'));
  const data = {
    text: 'a', n: 1.5, flag: false, none: null,
    when: new Timestamp(1735787045, 123456000),
    where: new GeoPoint(-23.5, -46.6),
    ref: db.doc('restore_other/x'),
    blob: Buffer.from('ola'),
    nested: { list: [1, { when: new Timestamp(1, 0) }] },
  };
  await db.doc('restore_sample/a').set(data);
  await db.doc('restore_sample/b').set({ n: 2 });
  await exportCollections(db, root, { collections: ['restore_sample'], now });
  const original = (await db.doc('restore_sample/a').get()).data();
  await db.doc('restore_sample/a').delete();
  await db.doc('restore_sample/b').delete();
  return { folder: join(root, '2026-12-17T033000Z'), original };
}

describe('restore', () => {
  it('brings back every document with its Firestore types', async () => {
    const { folder, original } = await backupOfSample();
    expect(await restoreBackup(db, folder)).toEqual({ restore_sample: { created: 2, skipped: 0 } });
    expect((await db.doc('restore_sample/a').get()).data()).toEqual(original);
  });

  it('never overwrites a document that already exists', async () => {
    const { folder } = await backupOfSample();
    await db.doc('restore_sample/b').set({ n: 99 });
    expect(await restoreBackup(db, folder)).toEqual({ restore_sample: { created: 1, skipped: 1 } });
    expect((await db.doc('restore_sample/b').get()).data()).toEqual({ n: 99 });
  });

  it('writes nothing on a dry run', async () => {
    const { folder } = await backupOfSample();
    expect(await restoreBackup(db, folder, { dryRun: true })).toEqual({ restore_sample: { created: 0, skipped: 0 } });
    expect((await db.collection('restore_sample').get()).size).toBe(0);
  });

  it('writes nothing when a file does not match the manifest', async () => {
    const { folder } = await backupOfSample();
    const file = join(folder, 'restore_sample.jsonl');
    await writeFile(file, (await readFile(file, 'utf8')).split('\n')[0] + '\n');
    await expect(restoreBackup(db, folder)).rejects.toThrow('manifest');
    expect((await db.collection('restore_sample').get()).size).toBe(0);
  });

  it('only writes outside the emulator when the project is confirmed', () => {
    expect(() => assertTarget({ GCLOUD_PROJECT: 'demo-fluxo', FIRESTORE_EMULATOR_HOST: 'x' })).not.toThrow();
    expect(() => assertTarget({ GCLOUD_PROJECT: 'real' })).toThrow();
    expect(() => assertTarget({ GCLOUD_PROJECT: 'real', RESTORE_CONFIRM_PROJECT: 'other' })).toThrow();
    expect(() => assertTarget({ FIRESTORE_EMULATOR_HOST: 'x' })).toThrow();
    expect(() => assertTarget({ GCLOUD_PROJECT: 'real', RESTORE_CONFIRM_PROJECT: 'real' })).not.toThrow();
  });
});
