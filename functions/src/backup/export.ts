import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { FieldPath, Timestamp, GeoPoint, DocumentReference, type Firestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore';

function encode(value: unknown): unknown {
  if (value instanceof Timestamp) return { __type: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds, iso: value.toDate().toISOString() };
  if (value instanceof GeoPoint) return { __type: 'geopoint', value: `${value.latitude},${value.longitude}` };
  if (value instanceof DocumentReference) return { __type: 'reference', value: value.path };
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { __type: 'bytes', value: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)]));
  return value;
}

export async function exportCollections(db: Firestore, outDir: string, opts: { collections?: string[]; now: () => Date }) {
  const createdAt = opts.now().toISOString();
  const name = createdAt.slice(0, 19).replaceAll(':', '') + 'Z';
  const selected = opts.collections ?? (await db.listCollections()).map(collection => collection.id).sort();
  if (new Set(selected).size !== selected.length || selected.some(c => !c || c === '.' || c === '..' || c.includes('/') || c.includes('\\'))) throw new Error('Invalid collection list');
  await mkdir(outDir, { recursive: true, mode: 0o700 });
  const tmp = join(outDir, `.${name}.${randomUUID()}.tmp`);
  const final = join(outDir, name);
  await mkdir(tmp, { mode: 0o700 });
  const collections: Record<string, number> = Object.create(null) as Record<string, number>;
  try {
    for (const collection of selected) {
      const file = await open(join(tmp, `${collection}.jsonl`), 'wx', 0o600);
      let count = 0;
      try {
        let last: QueryDocumentSnapshot | undefined;
        while (true) {
          let query = db.collection(collection).orderBy(FieldPath.documentId()).limit(300);
          if (last) query = query.startAfter(last);
          const page = await query.get();
          for (const doc of page.docs) {
            await file.writeFile(JSON.stringify({ id: doc.id, data: encode(doc.data()) }) + '\n');
            count++;
          }
          if (page.size < 300) break;
          last = page.docs[page.docs.length - 1];
        }
      } finally { await file.close(); }
      collections[collection] = count;
    }
    const manifest = { createdAt, collections };
    await writeFile(join(tmp, 'MANIFEST.json'), JSON.stringify(manifest) + '\n', { mode: 0o600, flag: 'wx' });
    await rename(tmp, final);
    return manifest;
  } catch (error) {
    await rm(tmp, { recursive: true, force: true });
    throw error;
  }
}
