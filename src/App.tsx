import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/schema'
import TabBar, { type TabName } from './ui/TabBar'
import Home from './screens/Home'
import AddTransaction from './screens/AddTransaction'
import History from './screens/History'
import Goals from './screens/Goals'
import GoalDetail from './screens/GoalDetail'
import SavingsAction from './screens/SavingsAction'
import Review from './screens/Review'
import Overspend from './screens/Overspend'
import Budget from './screens/Budget'
import BudgetCategories from './screens/BudgetCategories'
import Settings from './screens/Settings'
import Onboarding from './screens/Onboarding'

// Which tab is highlighted for a path, or null when the tab bar is hidden.
function tabFor(path: string): TabName | null | undefined {
  if (path === '/') return 'home'
  if (path.startsWith('/goals')) return 'goals'
  if (path.startsWith('/review')) return 'review'
  if (path.startsWith('/budget')) return 'budget'
  if (path.startsWith('/add') || path.startsWith('/overspend') || path.startsWith('/onboarding')) return null
  return undefined // e.g. /history, /settings: bar visible, no tab active
}

export default function App() {
  const { pathname } = useLocation()
  const tab = tabFor(pathname)
  const gate = useLiveQuery(async () => ({ onboarded: (await db.settings.get('settings'))?.onboarded === true }), [])
  if (!gate) return null
  if (!gate.onboarded && pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
  // Onboarding is unreachable once done; this also lands a fresh Start on Home.
  if (gate.onboarded && pathname === '/onboarding') return <Navigate to="/" replace />
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/add" element={<AddTransaction />} />
        <Route path="/history" element={<History />} />
        <Route path="/goals" element={<Goals />} />
        <Route path="/goals/:id" element={<GoalDetail />} />
        <Route path="/goals/:id/:action" element={<SavingsAction />} />
        <Route path="/savings/reconcile" element={<SavingsAction mode="reconcile" />} />
        <Route path="/review/:weekStart?" element={<Review />} />
        <Route path="/overspend/:weekStart" element={<Overspend />} />
        <Route path="/budget" element={<Budget />} />
        <Route path="/budget/categories" element={<BudgetCategories />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/onboarding" element={<Onboarding />} />
      </Routes>
      {tab !== null && <TabBar active={tab} />}
    </>
  )
}
