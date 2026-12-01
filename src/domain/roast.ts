import { wholeDT } from './money'
import { getISOWeek, parseISO } from 'date-fns'
import type { Category, Goal, Settings, Transaction } from '../db/schema'
import { goalDays } from './goals'
import { streak, type WeekResult } from './weekResults'

export type Tone = Settings['tone']

/** Exactly the payload a later Worker sends to Gemini. Amounts are millimes. */
export interface RoastFacts {
  weekLabel: string
  spent: number
  allowance: number
  over: number
  leftover: number
  topCategory: { name: string; amount: number }
  goalName: string
  goalDays: number // + later, - sooner
  streak: number
  overWeeksThisMonth: number
  emergenciesThisMonth: number
  emergencyLimit: number
}

export interface FactsContext {
  categories: Pick<Category, 'id' | 'name'>[]
  goal?: Pick<Goal, 'name'> | null
  pace: number
  results: WeekResult[]
  transactions: Transaction[]
  settings: Pick<Settings, 'emergencyLimit'>
}

export function weekNumber(weekStart: string): number {
  return getISOWeek(parseISO(weekStart))
}

export function buildFacts(result: WeekResult, ctx: FactsContext): RoastFacts {
  const month = result.weekStart.slice(0, 7)
  const top = result.byCategory[0]
  const name = top ? ctx.categories.find((c) => c.id === top.categoryId)?.name : undefined
  const days =
    result.over > 0 ? goalDays(result.over, ctx.pace) : -goalDays(result.leftover, ctx.pace)
  const upTo = ctx.results.filter((r) => r.weekStart <= result.weekStart)
  return {
    weekLabel: `Week ${weekNumber(result.weekStart)}`,
    spent: result.spent,
    allowance: result.allowance,
    over: result.over,
    leftover: result.leftover,
    topCategory: top ? { name: name ?? 'Other', amount: top.amount } : { name: 'nothing', amount: 0 },
    goalName: ctx.goal?.name ?? '',
    goalDays: days === 0 ? 0 : days,
    streak: streak(upTo),
    overWeeksThisMonth: ctx.results.filter(
      (r) => r.closed && r.over > 0 && r.weekStart.slice(0, 7) === month,
    ).length,
    emergenciesThisMonth: ctx.transactions.filter(
      (t) => t.kind === 'spend' && t.outside && t.at.slice(0, 7) === month,
    ).length,
    emergencyLimit: ctx.settings.emergencyLimit,
  }
}

const dt = (m: number) => wholeDT(m)
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

interface V {
  over: number
  spent: number
  allowance: number
  left: number
  cat: string
  catAmt: number
  goal: string
  days: number
  streak: number
  overWeeks: number
}

type Template = (v: V) => string

const OVER: Record<Tone, Template[]> = {
  gentle: [
    (v) => `You went ${v.over} DT over this week, mostly on ${v.cat} (${v.catAmt} DT). It happens. Next week's budget is a little tighter, and you can still get back on track.`,
    (v) => `A tougher week: ${v.spent} DT spent against ${v.allowance} DT. ${v.cat} was the biggest part. Take a breath and start fresh on Monday.`,
    (v) => `${v.over} DT over this time. ${v.goal} moves ${plural(v.days, 'day')} further out, which is easy to win back. One calm week and you are level again.`,
    (v) => `This week ran ${v.over} DT past the plan, with ${v.cat} leading the way. Be kind to yourself, then keep an eye on it next week.`,
  ],
  direct: [
    (v) => `${v.over} DT over. ${v.cat} took ${v.catAmt} DT of the ${v.spent} DT you spent. Next week's budget shrinks to make up for it.`,
    (v) => `You spent ${v.spent} DT against ${v.allowance} DT. That is ${v.over} DT over, and ${v.goal} slips ${plural(v.days, 'day')}. Cut ${v.cat} first.`,
    (v) => `Over budget by ${v.over} DT. The biggest line was ${v.cat} at ${v.catAmt} DT. Streak is back to 0. Fix it next week.`,
    (v) => `Overspent by ${v.over} DT, ${plural(v.overWeeks, 'week')} over this month so far. ${v.cat} is where the money went. Tighten it up.`,
  ],
  brutal: [
    (v) => `Haha. ${v.catAmt} DT on ${v.cat}. Incredible. You are ${v.over} DT over and acting rich on a broke budget. ${v.goal} just moved ${plural(v.days, 'day')} further away. Winners stack money. You're stacking receipts.`,
    (v) => `${v.over} DT over. Who were you trying to impress with all that ${v.cat}, the waiter? You're broke because of this, and it's honestly hilarious to watch. Loser with a wallet, congrats.`,
    (v) => `Wow. ${v.spent} DT spent on a ${v.allowance} DT week, ${v.cat} leading the charge. That's ${v.over} DT over. ${v.goal} is ${plural(v.days, 'day')} further away, but sure, treat yourself. Winners stack money. You're stacking receipts.`,
    (v) => `Haha. ${plural(v.overWeeks, 'week')} over this month, and this one is ${v.over} DT over thanks to ${v.cat}. Short memory, big appetite, empty wallet. Rich people transfer. You donate to ${v.cat}.`,
  ],
}

const UNDER: Record<Tone, Template[]> = {
  gentle: [
    (v) => `Nice week. You spent ${v.spent} DT of ${v.allowance} DT and kept ${v.left} DT. ${v.goal} gets ${plural(v.days, 'day')} closer if you move it across.`,
    (v) => `You stayed within budget and have ${v.left} DT left over. That is a ${plural(v.streak, 'week')} streak. Well done, keep the rhythm going.`,
    (v) => `A calm, steady week: ${v.spent} DT spent, ${v.left} DT saved. Moving it to ${v.goal} brings the date ${plural(v.days, 'day')} closer.`,
    (v) => `Good job. ${v.left} DT under the plan, with ${v.cat} your biggest spend. Every week like this adds up.`,
  ],
  direct: [
    (v) => `${v.left} DT saved. You spent ${v.spent} DT of ${v.allowance} DT. Move it to ${v.goal} and the date comes ${plural(v.days, 'day')} closer.`,
    (v) => `Under budget by ${v.left} DT. Streak: ${plural(v.streak, 'week')}. ${v.cat} was your biggest line at ${v.catAmt} DT.`,
    (v) => `On plan. ${v.spent} of ${v.allowance} DT spent, ${v.left} DT left. Transfer it before it gets spent.`,
    (v) => `${v.left} DT left over this week, ${plural(v.days, 'day')} off the date for ${v.goal}. Keep ${v.cat} in check and repeat it.`,
  ],
  brutal: [
    (v) => `Wow, ${v.left} whole DT saved. Should we throw you a parade? Call the bank, a legend is born. Now move it to ${v.goal} before you "treat yourself" like the broke genius you are.`,
    (v) => `Haha. ${v.left} DT saved. Slow clap. ${plural(v.streak, 'week')} without embarrassing yourself, I'm almost proud. Broke people celebrate. Rich people transfer.`,
    (v) => `${v.spent} DT out of ${v.allowance} DT, and you kept ${v.left} DT. Should we hang a medal on you? Even ${v.cat} could not ruin it. Move it to ${v.goal}. Winners stack money.`,
    (v) => `Fine, ${v.left} DT saved, ${plural(v.days, 'day')} off ${v.goal}. Applause, everyone. Do it again next week and I might stop laughing. Transfer it now, genius.`,
  ],
}

export const ROAST_TEMPLATES = { over: OVER, under: UNDER }

export function templateRoast(facts: RoastFacts, tone: Tone, seed: number): string {
  const over = facts.over > 0
  const list = (over ? OVER : UNDER)[tone]
  const pick = list[Math.abs(Math.trunc(seed)) % list.length]
  return pick({
    over: wholeDT(facts.over, 'ceil'),
    spent: dt(facts.spent),
    allowance: dt(facts.allowance),
    left: dt(facts.leftover),
    cat: facts.topCategory.name,
    catAmt: dt(facts.topCategory.amount),
    goal: facts.goalName || 'your goal',
    days: Math.abs(facts.goalDays),
    streak: facts.streak,
    overWeeks: facts.overWeeksThisMonth,
  })
}
