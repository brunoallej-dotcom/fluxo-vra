import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

export async function pruneOld(outDir: string, keepDays = 14, now: Date = new Date()): Promise<string[]> {
  if (!Number.isFinite(keepDays) || keepDays < 0) throw new Error('Invalid retention');
  const entries = await readdir(outDir, { withFileTypes: true });
  const backups = entries.filter(e => e.isDirectory() && /^\d{4}-\d{2}-\d{2}T\d{6}Z$/.test(e.name)).map(e => {
    const name = e.name;
    const date = new Date(`${name.slice(0, 10)}T${name.slice(11, 13)}:${name.slice(13, 15)}:${name.slice(15, 17)}Z`);
    const valid = Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19).replaceAll(':', '') + 'Z' === name;
    return { name, time: valid ? date.getTime() : NaN };
  }).filter(e => Number.isFinite(e.time)).sort((a, b) => b.time - a.time);
  const deleted: string[] = [];
  for (const item of backups.slice(1)) {
    if (item.time < now.getTime() - keepDays * 86400000) {
      await rm(join(outDir, item.name), { recursive: true });
      deleted.push(item.name);
    }
  }
  return deleted;
}
