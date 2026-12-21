import Dexie, { type Table } from 'dexie';

export interface SnapshotRecord {
  key: string;
  updatedAt: string;
  payload: string;
}

export interface FileBlobRecord {
  fileId: string;
  mimeType: string;
  fileName: string;
  blob: Blob;
  academicYear: string;
  updatedAt: string;
}

class BetterBoostcampDB extends Dexie {
  snapshots!: Table<SnapshotRecord, string>;
  fileBlobs!: Table<FileBlobRecord, string>;

  constructor() {
    super('BetterBoostcampV6DB');
    this.version(1).stores({
      snapshots: 'key, updatedAt',
    });
    this.version(2).stores({
      snapshots: 'key, updatedAt',
      fileBlobs: 'fileId, academicYear, updatedAt',
    });
  }
}

export const db = new BetterBoostcampDB();

export async function saveWorkspaceSnapshot(payload: unknown): Promise<void> {
  try {
    await db.snapshots.put({
      key: 'workspace-v6',
      updatedAt: new Date().toISOString(),
      payload: JSON.stringify(payload),
    });
  } catch {
    // Graceful fallback when IndexedDB is restricted (private mode / headless)
  }
}

export async function loadWorkspaceSnapshot<T>(): Promise<T | null> {
  try {
    const row = await db.snapshots.get('workspace-v6');
    if (!row) return null;
    return JSON.parse(row.payload) as T;
  } catch {
    return null;
  }
}

export async function clearWorkspaceSnapshot(): Promise<void> {
  try {
    await db.snapshots.delete('workspace-v6');
    await db.fileBlobs.clear();
  } catch {
    // Ignore
  }
}

export async function saveFileBlob(record: Omit<FileBlobRecord, 'updatedAt'>): Promise<void> {
  try {
    await db.fileBlobs.put({
      ...record,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Ignore if IndexedDB quota or private browsing blocks storage
  }
}

export async function loadFileBlob(fileId: string): Promise<FileBlobRecord | null> {
  try {
    return (await db.fileBlobs.get(fileId)) ?? null;
  } catch {
    return null;
  }
}

export async function deleteFileBlob(fileId: string): Promise<void> {
  try {
    await db.fileBlobs.delete(fileId);
  } catch {
    // Ignore
  }
}

/**
 * Automatic annual purge: deletes stored binary files belonging to a previous academic year
 * so IndexedDB never bloats across years (2 semesters per year, purged at each new year).
 */
export async function purgePreviousAcademicYearBlobs(currentAcademicYear: string): Promise<number> {
  try {
    const stale = await db.fileBlobs
      .filter((row) => Boolean(row.academicYear) && row.academicYear !== currentAcademicYear)
      .toArray();
    if (stale.length === 0) return 0;
    await db.fileBlobs.bulkDelete(stale.map((r) => r.fileId));
    return stale.length;
  } catch {
    return 0;
  }
}
