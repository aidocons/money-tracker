import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import Icon, { type IconName } from './Icon'

export type TabName = 'home' | 'goals' | 'review' | 'budget'

const tabs: { name: TabName; label: string; to: string }[] = [
  { name: 'home', label: 'Home', to: '/' },
  { name: 'goals', label: 'Goals', to: '/goals' },
  { name: 'review', label: 'Review', to: '/review' },
  { name: 'budget', label: 'Budget', to: '/budget' },
]

const navStyle: CSSProperties = {
  position: 'fixed',
  left: 0,
  right: 0,
  bottom: 0,
  height: 'calc(var(--tabbar-h) + var(--safe-bottom))',
  background: 'var(--card)',
  borderTop: '1px solid var(--line)',
  display: 'grid',
  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
  alignItems: 'start',
  paddingTop: 10,
}

const tabStyle = (active: boolean): CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 4,
  textDecoration: 'none',
  color: active ? 'var(--ink)' : 'var(--faint)',
  fontSize: 11,
  fontWeight: 600,
})

const plusStyle: CSSProperties = {
  textDecoration: 'none',
  marginTop: -4,
  width: 52,
  height: 52,
  borderRadius: 26,
  background: 'var(--accent)',
  color: '#FFFFFF',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxShadow: '0 4px 12px rgba(4,120,87,0.30)',
}

function Tab({ name, label, to, active }: { name: TabName; label: string; to: string; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} style={tabStyle(active)}>
      <Icon name={name as IconName} />
      {label}
    </Link>
  )
}

export default function TabBar({ active }: { active?: TabName }) {
  const [home, goals, review, budget] = tabs
  return (
    <nav aria-label="Main" style={navStyle}>
      <Tab {...home} active={active === 'home'} />
      <Tab {...goals} active={active === 'goals'} />
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Link to="/add" aria-label="Log a spend" style={plusStyle}>
          <Icon name="plus" />
        </Link>
      </div>
      <Tab {...review} active={active === 'review'} />
      <Tab {...budget} active={active === 'budget'} />
    </nav>
  )
}
