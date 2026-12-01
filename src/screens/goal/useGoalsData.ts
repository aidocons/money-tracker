import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/schema'
import { DEFAULT_SETTINGS } from '../../db/repo'

export function useGoalsData() {
  return useLiveQuery(async () => {
    const [goals, savings, settings] = await Promise.all([
      db.goals.toArray(), db.savings.toArray(), db.settings.get('settings'),
    ])
    return { goals: goals.filter((g) => !g.archivedAt), savings, settings: settings ?? DEFAULT_SETTINGS }
  }, [])
}
