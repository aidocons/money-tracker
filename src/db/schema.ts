import Dexie, { type Table } from 'dexie'

export interface Transaction {
  id: string
  kind: 'spend' | 'income'
  amount: number // millimes
  categoryId: string
  at: string // ISO local datetime
  note?: string
  outside?: 'emergency' | 'bill'
  splurge?: boolean
  fixedCostId?: string
  createdAt: string
  updatedAt: string
}

export interface SavingsEntry {
  id: string
  goalId: string | null // null = unassigned
  type: 'start' | 'transfer' | 'withdrawal' | 'adjust' | 'sweep' | 'tax'
  amount: number // signed millimes
  at: string
  reason?: string
  emergency?: boolean
  payback?: boolean // emergency withdrawal to be refilled by later sweeps
  weekStart?: string
  createdAt: string
  updatedAt: string
}

export interface Goal {
  id: string
  name: string
  target: number
  isMain: boolean
  savingsShare: number // 0-100
  createdAt: string
  updatedAt: string
  archivedAt?: string
  celebrated?: number[] // milestone percents already celebrated
  preReached?: number[] // milestones the starting balance already reached (in celebrated, earn no rich night)
}

export interface Category {
  id: string
  name: string
  kind: 'spend' | 'income'
  lastUsedAt?: string
  createdAt: string
  updatedAt: string
}

export interface FixedCost {
  id: string
  name: string
  amount: number
  dueDay: number // 1-31
  createdAt: string
  updatedAt: string
}

export interface BudgetChange {
  id: string
  monthlyBudget: number
  effectiveFrom: string // YYYY-MM-DD
  reason?: string
  createdAt: string
}

export interface Settings {
  id: 'settings'
  plannedMonthlySavings: number
  tone: 'gentle' | 'direct' | 'brutal'
  overspendTax: { on: boolean; percent: number }
  splurgeAmount: number
  emergencyLimit: number
  notify: {
    reviewTime: '08:00'
    midweek: 'Wed 19:00'
    dailyReminder: boolean
    dailyTime: '21:00'
  }
  onboarded: boolean
}

export interface WeekMeta {
  weekStart: string // YYYY-MM-DD Monday
  videoPlayed: boolean
  lastVideo?: string
  settledAt?: string
}

export class GoalpostDB extends Dexie {
  transactions!: Table<Transaction, string>
  savings!: Table<SavingsEntry, string>
  goals!: Table<Goal, string>
  categories!: Table<Category, string>
  fixedCosts!: Table<FixedCost, string>
  budgetChanges!: Table<BudgetChange, string>
  settings!: Table<Settings, string>
  weekMeta!: Table<WeekMeta, string>

  constructor(name = 'goalpost') {
    super(name)
    this.version(1).stores({
      transactions: 'id, at, kind, categoryId',
      savings: 'id, goalId, at, type',
      goals: 'id',
      categories: 'id, kind, lastUsedAt',
      fixedCosts: 'id',
      budgetChanges: 'id, effectiveFrom',
      settings: 'id',
      weekMeta: 'weekStart',
    })
  }
}

export const db = new GoalpostDB()
