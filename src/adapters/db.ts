import Dexie, { type Table } from 'dexie';

export interface SnapshotRecord {
  key: string;
  updatedAt: string;
  payload: string;
}

class BetterBoostcampDB extends Dexie {
  snapshots!: Table<SnapshotRecord, string>;

  constructor() {
    super('BetterBoostcampV6DB');
    this.version(1).stores({
      snapshots: 'key, updatedAt',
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
  } catch {
    // Ignore
  }
}
