import { db, type Category, type SavingsEntry, type Settings, type Transaction } from './schema'
import { nowLocalISO } from '../domain/time'

const newId = () => crypto.randomUUID()

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  plannedMonthlySavings: 600000,
  tone: 'direct',
  overspendTax: { on: false, percent: 15 },
  splurgeAmount: 80000,
  emergencyLimit: 4,
  notify: { reviewTime: '08:00', midweek: 'Wed 19:00', dailyReminder: true, dailyTime: '21:00' },
  onboarded: false,
}

const DEFAULT_SPEND = ['Eating out', 'Dates', 'Groceries', 'Transport', 'Going out', 'Other']
const DEFAULT_INCOME = ['Salary', 'Freelance', 'Bonus', 'Other']

/** Deep-merge a stored (possibly older/partial) settings row over the defaults. */
export function mergeSettings(row?: Partial<Settings> | null): Settings {
  const d = structuredClone(DEFAULT_SETTINGS)
  if (!row) return d
  return {
    ...d,
    ...row,
    id: 'settings',
    overspendTax: { ...d.overspendTax, ...(row.overspendTax ?? {}) },
    notify: { ...d.notify, ...(row.notify ?? {}) },
  }
}

export const repo = {
  async addTransaction(t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = newId()
    const now = nowLocalISO()
    await db.transaction('rw', db.transactions, db.categories, async () => {
      await db.transactions.add({ ...t, id, createdAt: now, updatedAt: now })
      await db.categories.update(t.categoryId, { lastUsedAt: now })
    })
    return id
  },

  async updateTransaction(
    id: string,
    patch: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<void> {
    await db.transactions.update(id, { ...patch, updatedAt: nowLocalISO() })
  },

  async deleteTransaction(id: string): Promise<void> {
    await db.transactions.delete(id)
  },

  async addSavings(e: Omit<SavingsEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = newId()
    const now = nowLocalISO()
    await db.savings.add({ ...e, id, createdAt: now, updatedAt: now })
    return id
  },

  async addCategory(name: string, kind: Category['kind']): Promise<string> {
    const id = newId()
    const now = nowLocalISO()
    await db.categories.add({ id, name, kind, createdAt: now, updatedAt: now })
    return id
  },

  async getSettings(): Promise<Settings> {
    return db.transaction('rw', db.settings, async () => {
      const existing = await db.settings.get('settings')
      if (existing) return mergeSettings(existing)
      const created: Settings = structuredClone(DEFAULT_SETTINGS)
      await db.settings.add(created)
      return created
    })
  },

  async seedDefaults(): Promise<void> {
    await db.transaction('rw', db.categories, async () => {
      if ((await db.categories.count()) > 0) return
      const now = nowLocalISO()
      const mk = (name: string, kind: Category['kind']): Category => ({
        id: newId(), name, kind, createdAt: now, updatedAt: now,
      })
      await db.categories.bulkAdd([
        ...DEFAULT_SPEND.map((n) => mk(n, 'spend')),
        ...DEFAULT_INCOME.map((n) => mk(n, 'income')),
      ])
    })
  },
}
