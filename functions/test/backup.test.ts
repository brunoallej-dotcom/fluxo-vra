import { mkdtemp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { db } from './firestore.fixture.js';
import { exportCollections } from '../src/backup/export.js';
import { pruneOld } from '../src/backup/retention.js';

const now = new Date('2026-12-17T03:30:00.000Z');
let root = '';
afterEach(async () => { if (root) await rm(root, { recursive: true, force: true }); });
async function setup() { root = await mkdtemp(join(tmpdir(), 'fluxo-backup-')); return root; }

describe('backup', () => {
  it('exports every page, nested timestamps and empty collections, and restores documents', async () => {
    const dir = await setup();
    const stamp = new Timestamp(1735787045, 123456000);
    const source = db.collection('backup_source');
    const batch = db.batch();
    for (let i = 0; i < 305; i++) batch.set(source.doc(`doc${String(i).padStart(3, '0')}`), { n: i, nested: { timestamp: stamp, array: ['text', i] } });
    await batch.commit();
    const manifest = await exportCollections(db, dir, { collections: ['backup_source', 'backup_empty'], now: () => now });
    expect(manifest.collections).toEqual({ backup_source: 305, backup_empty: 0 });
    const folder = join(dir, '2026-12-17T033000Z');
    expect(JSON.parse(await readFile(join(folder, 'MANIFEST.json'), 'utf8'))).toEqual(manifest);
    expect(await readFile(join(folder, 'backup_empty.jsonl'), 'utf8')).toBe('');
    expect((await stat(folder)).mode & 0o777).toBe(0o700);
    for (const file of ['backup_source.jsonl', 'backup_empty.jsonl', 'MANIFEST.json']) expect((await stat(join(folder, file))).mode & 0o777).toBe(0o600);
    const lines = (await readFile(join(folder, 'backup_source.jsonl'), 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(305);
    const original = await source.orderBy('__name__').get();
    const cleanup = db.batch();
    for (const doc of original.docs) cleanup.delete(doc.ref);
    await cleanup.commit();
    const restore = db.collection('backup_restored');
    const batch2 = db.batch();
    for (const line of lines) {
      const row = JSON.parse(line) as { id: string; data: { n: number; nested: { timestamp: { __type: string; seconds: number; nanoseconds: number; iso: string }; array: (string | number)[] } } };
      expect(row.data.nested.timestamp).toEqual({ __type: 'timestamp', seconds: stamp.seconds, nanoseconds: stamp.nanoseconds, iso: stamp.toDate().toISOString() });
      batch2.set(restore.doc(row.id), { ...row.data, nested: { ...row.data.nested, timestamp: new Timestamp(row.data.nested.timestamp.seconds, row.data.nested.timestamp.nanoseconds) } });
    }
    await batch2.commit();
    const restored = await restore.orderBy('__name__').get();
    expect(restored.docs.map(d => [d.id, d.data()])).toEqual(original.docs.map(d => [d.id, d.data()]));
  });

  it('discovers all root collections when no list is provided', async () => {
    const dir = await setup();
    const names = ['fluxo_deals', 'fluxo_sm_posts', 'fluxo_cw_weeks', 'zz_nova'];
    const batch = db.batch();
    for (const name of names) batch.set(db.collection(name).doc('sample'), { value: 1 });
    await batch.commit();
    const manifest = await exportCollections(db, dir, { now: () => now });
    expect(Object.keys(manifest.collections)).toEqual([...names].sort());
    for (const name of names) expect(manifest.collections[name]).toBe(1);
    expect(JSON.parse(await readFile(join(dir, '2026-12-17T033000Z', 'MANIFEST.json'), 'utf8'))).toEqual(manifest);
  });

  it('does not publish a partial directory on failure', async () => {
    const dir = await setup();
    const broken = { collection: () => { throw new Error('read failed'); } } as unknown as Firestore;
    await expect(exportCollections(broken, dir, { collections: ['backup_source'], now: () => now })).rejects.toThrow();
    expect(await readdir(dir)).toEqual([]);
  });

  it('removes only old matching directories and keeps the latest', async () => {
    const dir = await setup();
    for (const name of ['2026-01-01T000000Z', '2026-02-01T000000Z', 'other', '2026-99-99T000000Z']) await mkdir(join(dir, name));
    expect(await pruneOld(dir, 14, now)).toEqual(['2026-01-01T000000Z']);
    expect((await readdir(dir)).sort()).toEqual(['2026-02-01T000000Z', '2026-99-99T000000Z', 'other']);
  });
});
