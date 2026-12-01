import type { ReactNode } from 'react'

export type IconName =
  | 'home' | 'goals' | 'review' | 'budget' | 'plus' | 'back' | 'search' | 'edit'
  | 'gear' | 'car' | 'alert' | 'check' | 'close' | 'chevron-down' | 'delete' | 'minus' | 'backspace'

/** Cog outline: 8 teeth around the 24x24 centre. */
function cogPath(): string {
  const pt = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180
    return `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`
  }
  const pts: string[] = []
  for (let i = 0; i < 8; i++) {
    const c = i * 45
    pts.push(pt(7.6, c - 15), pt(10, c - 8), pt(10, c + 8), pt(7.6, c + 15))
  }
  return `M${pts.join(' L')} Z`
}

const paths: Record<IconName, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  goals: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  review: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  budget: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="3" />
      <path d="M3 10h18M7 3v3M17 3v3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="m15 5-7 7 7 7" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  edit: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z M13.5 6.5l4 4" />,
  gear: (
    <>
      <path d={cogPath()} />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  car: (
    <>
      <path d="M5 16V11l2-5h10l2 5v5M3 16h18M5 16v3M19 16v3" />
      <circle cx="8" cy="13" r="1" />
      <circle cx="16" cy="13" r="1" />
    </>
  ),
  alert: <path d="M12 4 2.5 20h19zM12 10v4M12 17.5v.01" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  minus: <path d="M5 12h14" />,
  backspace: <path d="M21 5H8.5L3 12l5.5 7H21a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM11.5 9l6 6M17.5 9l-6 6" />,
  delete: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
}

export default function Icon({
  name,
  size = 24,
  strokeWidth = 2,
}: {
  name: IconName
  size?: number
  strokeWidth?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'plus' ? 2.5 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
    >
      {paths[name]}
    </svg>
  )
}
