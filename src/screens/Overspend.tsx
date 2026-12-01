import { formatWholeDT } from '../domain/money'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getISOWeek, parseISO } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import { DEFAULT_SETTINGS } from '../db/repo'
import { nowLocalISO } from '../domain/time'
import { goalDays, goalPace } from '../domain/goals'
import { deferVideo, pickVideo } from '../domain/videos'
import { useWeeks } from '../hooks/useWeeks'

const STALL_MS = 10_000
const FALLBACK_SECONDS = 15
const FALLBACK_LINE =
  'Haha. Over budget again. The video didn’t even load and you still managed to lose.'

const pad = (n: number) => String(n).padStart(2, '0')

async function loadManifest(): Promise<string[]> {
  try {
    const res = await fetch('/videos/manifest.json')
    if (!res.ok) return []
    const list: unknown = await res.json()
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === 'string' && n !== '') : []
  } catch {
    return []
  }
}

export default function Overspend() {
  const { weekStart = '' } = useParams()
  const navigate = useNavigate()
  const { results, loading } = useWeeks()
  const goalData = useLiveQuery(async () => {
    const [goals, savings, settings] = await Promise.all([
      db.goals.toArray(),
      db.savings.toArray(),
      db.settings.get('settings'),
    ])
    return { goals, savings, settings: settings ?? DEFAULT_SETTINGS }
  }, [])

  const [video, setVideo] = useState<string | null>(null)
  const [fallback, setFallback] = useState(false)
  const [ended, setEnded] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [needsPlay, setNeedsPlay] = useState(false)
  const [progress, setProgress] = useState(0)
  const [remaining, setRemaining] = useState<number | null>(null)
  const [fallbackLeft, setFallbackLeft] = useState(FALLBACK_SECONDS)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busy = useRef(false)

  // Choose a clip once: manifest fetch + the last clip used on the most recent week.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [manifest, metas] = await Promise.all([loadManifest(), db.weekMeta.toArray()])
      if (cancelled) return
      if (manifest.length === 0) return setFallback(true)
      const last = metas
        .filter((m) => m.lastVideo)
        .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))[0]?.lastVideo
      setVideo(pickVideo(manifest, last))
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const clearStall = () => {
    if (stallTimer.current) clearTimeout(stallTimer.current)
    stallTimer.current = null
  }
  useEffect(() => clearStall, [])

  const failToFallback = () => {
    clearStall()
    setFallback(true)
  }
  const startStall = () => {
    if (!stallTimer.current) stallTimer.current = setTimeout(failToFallback, STALL_MS)
  }

  // Try to autoplay with sound; iOS may refuse without a gesture.
  useEffect(() => {
    const el = videoRef.current
    if (!video || !el) return
    Promise.resolve(el.play()).catch(() => setNeedsPlay(true))
  }, [video])

  // Fallback countdown.
  useEffect(() => {
    if (!fallback) return
    const id = setInterval(() => setFallbackLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [fallback])

  const onPlay = () => {
    const el = videoRef.current
    if (el) Promise.resolve(el.play()).then(() => setNeedsPlay(false), () => setNeedsPlay(true))
  }

  const onTime = () => {
    clearStall()
    const el = videoRef.current
    if (!el || !el.duration || !isFinite(el.duration)) return
    setProgress(Math.min(100, (el.currentTime / el.duration) * 100))
    setRemaining(Math.max(0, Math.ceil(el.duration - el.currentTime)))
  }

  const finish = async (markPlayed: boolean) => {
    if (busy.current) return
    busy.current = true
    setSaveError(false)
    try {
      if (markPlayed && weekStart) {
        await db.transaction('rw', db.weekMeta, () =>
          db.weekMeta
            .get(weekStart)
            .then((meta) => db.weekMeta.put({ ...meta, weekStart, videoPlayed: true, lastVideo: video ?? undefined })),
        )
      } else if (weekStart) {
        deferVideo(weekStart)
      }
      navigate('/', { replace: true })
    } catch {
      setSaveError(true)
    } finally {
      busy.current = false
    }
  }

  const week = results.find((r) => r.weekStart === weekStart)
  const over = week?.over ?? 0
  let subtitle = `Week ${weekStart ? getISOWeek(parseISO(weekStart)) : ''}`
  if (goalData && !loading) {
    const active = goalData.goals.filter((g) => !g.archivedAt)
    const goal = active.find((g) => g.isMain)
    if (goal) {
      const pace = goalPace(goal, goalData.savings, goalData.settings, nowLocalISO().slice(0, 10))
      const d = goalDays(over, pace)
      subtitle += ` · ${goal.name} just moved ${d} ${d === 1 ? 'day' : 'days'} away`
    }
  }

  const unlocked = fallback ? fallbackLeft === 0 : ended
  const secs = fallback ? fallbackLeft : remaining
  const label = secs === null ? 'Watch it.' : `Watch it. ${secs}s`
  const barPct = fallback ? ((FALLBACK_SECONDS - fallbackLeft) / FALLBACK_SECONDS) * 100 : progress

  return (
    <main
      aria-label="Over budget"
      style={{ position: 'fixed', inset: 0, background: '#0B0B0C', color: '#fff', overflow: 'hidden', fontVariantNumeric: 'tabular-nums' }}
    >
      {!fallback && video && (
        <video
          ref={videoRef}
          data-testid="overspend-video"
          src={`/videos/${video}`}
          playsInline
          autoPlay
          muted={false}
          preload="auto"
          onTimeUpdate={onTime}
          onLoadedMetadata={onTime}
          onPlaying={() => {
            clearStall()
            setNeedsPlay(false)
          }}
          onWaiting={startStall}
          onStalled={startStall}
          onError={failToFallback}
          onEnded={() => {
            clearStall()
            setProgress(100)
            setRemaining(0)
            setEnded(true)
          }}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#1A1A1D' }}
        />
      )}
      {fallback && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 32px' }}>
          <p style={{ margin: 0, fontSize: 34, lineHeight: '40px', fontWeight: 800, letterSpacing: '-0.02em' }}>{FALLBACK_LINE}</p>
        </div>
      )}
      {!fallback && needsPlay && !ended && (
        <button
          type="button"
          onClick={onPlay}
          style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', height: 56, padding: '0 32px', borderRadius: 16, border: 0, background: '#fff', color: '#111827', font: '700 17px Inter, system-ui, sans-serif' }}
        >
          Play
        </button>
      )}

      <div style={{ position: 'absolute', left: 16, right: 16, top: 58, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div aria-hidden="true" style={{ height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
          <div data-testid="progress" style={{ width: `${barPct}%`, height: '100%', background: '#fff' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, background: '#DC2626', borderRadius: 999, padding: '5px 10px' }}>Over budget</span>
          {secs !== null && !unlocked && (
            <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>Can’t skip · 0:{pad(secs)}</span>
          )}
        </div>
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '80px 24px 40px', background: 'linear-gradient(180deg, rgba(11,11,12,0) 0%, rgba(11,11,12,0.92) 45%)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 44, lineHeight: '48px', fontWeight: 800, letterSpacing: '-0.03em' }}>{loading ? '' : `${formatWholeDT(over, { mode: 'ceil' })} over`}</span>
        <span style={{ fontSize: 16, fontWeight: 500, color: 'rgba(255,255,255,0.75)' }}>{subtitle}</span>
        {unlocked ? (
          <button
            type="button"
            onClick={() => void finish(!fallback)}
            style={{ marginTop: 20, height: 56, borderRadius: 16, border: 0, background: '#fff', color: '#111827', font: '700 17px Inter, system-ui, sans-serif' }}
          >
            I get it
          </button>
        ) : (
          <button
            type="button"
            disabled
            style={{ marginTop: 20, height: 56, borderRadius: 16, border: 0, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.55)', font: '700 17px Inter, system-ui, sans-serif' }}
          >
            {label}
          </button>
        )}
        {saveError && (
          <span role="alert" style={{ fontSize: 14, fontWeight: 500, color: '#FECACA' }}>Couldn’t save. Try again.</span>
        )}
      </div>
    </main>
  )
}
