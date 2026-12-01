import { db } from '../db/schema'

export const BACKUP_TABLES = [
  'transactions', 'savings', 'goals', 'categories', 'fixedCosts', 'budgetChanges', 'settings', 'weekMeta',
] as const

export interface BackupData {
  app: 'goalpost'
  version: 1
  exportedAt: string
  tables: Record<(typeof BACKUP_TABLES)[number], unknown[]>
}

export async function exportBackup(): Promise<Blob> {
  const tables = {} as BackupData['tables']
  await db.transaction('r', db.tables, async () => {
    for (const name of BACKUP_TABLES) tables[name] = await db.table(name).toArray()
  })
  const data: BackupData = { app: 'goalpost', version: 1, exportedAt: new Date().toISOString(), tables }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export function parseBackup(text: string): { ok: true; data: BackupData } | { ok: false; error: string } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' }
  }
  const o = raw as { app?: unknown; version?: unknown; tables?: Record<string, unknown> } | null
  if (!o || typeof o !== 'object' || o.app !== 'goalpost') {
    return { ok: false, error: 'That is not a Goalpost backup file.' }
  }
  if (o.version !== 1) return { ok: false, error: 'This backup version is not supported.' }
  const t = o.tables
  if (!t || typeof t !== 'object') return { ok: false, error: 'The backup has no data tables.' }
  for (const name of BACKUP_TABLES) {
    if (!Array.isArray(t[name])) return { ok: false, error: `The backup is missing the "${name}" table.` }
  }
  return { ok: true, data: raw as BackupData }
}

export async function importBackup(data: BackupData): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const name of BACKUP_TABLES) {
      const table = db.table(name)
      await table.clear()
      await table.bulkPut(data.tables[name])
    }
  })
}
