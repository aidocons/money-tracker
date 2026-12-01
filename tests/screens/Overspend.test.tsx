import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Overspend from '../../src/screens/Overspend'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'
const WEEK = '2026-11-23'

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.categories.add({ id: 'c1', name: 'Eating out', kind: 'spend', createdAt: stamp, updatedAt: stamp })
  await db.transactions.add({
    id: 't1', kind: 'spend', amount: 150000, categoryId: 'c1', at: '2026-11-26T09:15:00', createdAt: stamp, updatedAt: stamp,
  })
  await db.goals.add({
    id: 'g1', name: 'Car', target: 3000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp,
  })
}

function renderIt() {
  return render(
    <MemoryRouter initialEntries={[`/overspend/${WEEK}`]}>
      <Routes>
        <Route path="/overspend/:weekStart" element={<Overspend />} />
        <Route path="/" element={<div>home screen</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function mockManifest(names: string[] | 'fail') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      if (names === 'fail') throw new Error('offline')
      return { ok: true, json: async () => names } as Response
    }),
  )
}

describe('Overspend', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    sessionStorage.clear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    await seed()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('button disabled until ended event', async () => {
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    const video = (await screen.findByTestId('overspend-video')) as HTMLVideoElement
    expect(video).not.toHaveAttribute('controls')
    expect(video.getAttribute('src')).toBe('/videos/placeholder-1.mp4')
    expect(await screen.findByText(/DT over/)).toBeInTheDocument()
    expect(screen.getByText(/Week 48 · Car just moved/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Watch it/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'I get it' })).toBeNull()

    fireEvent.ended(video)
    const btn = await screen.findByRole('button', { name: 'I get it' })
    fireEvent.click(btn)
    expect(await screen.findByText('home screen')).toBeInTheDocument()
    const meta = await db.weekMeta.get(WEEK)
    expect(meta?.videoPlayed).toBe(true)
    expect(meta?.lastVideo).toBe('placeholder-1.mp4')
  })

  it('preserves settledAt when marking played', async () => {
    await db.weekMeta.put({ weekStart: WEEK, videoPlayed: false, settledAt: '2026-11-30T08:00:00' })
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    fireEvent.ended(await screen.findByTestId('overspend-video'))
    fireEvent.click(await screen.findByRole('button', { name: 'I get it' }))
    await screen.findByText('home screen')
    const meta = await db.weekMeta.get(WEEK)
    expect(meta).toMatchObject({ videoPlayed: true, settledAt: '2026-11-30T08:00:00' })
  })

  it('error shows fallback and does not mark played', async () => {
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    fireEvent.error(await screen.findByTestId('overspend-video'))
    expect(await screen.findByText(/The video didn’t even load/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Watch it\. 15s/ })).toBeDisabled()
    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    fireEvent.click(await screen.findByRole('button', { name: 'I get it' }))
    expect(await screen.findByText('home screen')).toBeInTheDocument()
    expect((await db.weekMeta.get(WEEK))?.videoPlayed ?? false).toBe(false)
  })

  it('a failed manifest goes straight to the fallback', async () => {
    mockManifest('fail')
    renderIt()
    expect(await screen.findByText(/The video didn’t even load/)).toBeInTheDocument()
    expect(screen.queryByTestId('overspend-video')).toBeNull()
  })

  it('a 10 s stall falls back; progress cancels the stall timer', async () => {
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    const video = await screen.findByTestId('overspend-video')
    fireEvent.waiting(video)
    fireEvent.timeUpdate(video)
    act(() => {
      vi.advanceTimersByTime(11_000)
    })
    expect(screen.queryByText(/The video didn’t even load/)).toBeNull()
    fireEvent.waiting(video)
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(await screen.findByText(/The video didn’t even load/)).toBeInTheDocument()
  })

  it('shows a single Play overlay when autoplay is blocked', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(new Error('NotAllowed'))
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    const playBtn = await screen.findByRole('button', { name: 'Play' })
    play.mockResolvedValue(undefined)
    fireEvent.click(playBtn)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Play' })).toBeNull())
    expect(play).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: /Watch it/ })).toBeDisabled()
  })

  it('shows a retryable error when saving fails', async () => {
    mockManifest(['placeholder-1.mp4'])
    renderIt()
    fireEvent.ended(await screen.findByTestId('overspend-video'))
    const put = vi.spyOn(db.weekMeta, 'put').mockRejectedValueOnce(new Error('quota'))
    fireEvent.click(await screen.findByRole('button', { name: 'I get it' }))
    expect(await screen.findByText('Couldn’t save. Try again.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'I get it' }))
    expect(await screen.findByText('home screen')).toBeInTheDocument()
    put.mockRestore()
  })

  it('dismissed fallback defers the video for the session only', async () => {
    mockManifest('fail')
    renderIt()
    await screen.findByText(/The video didn’t even load/)
    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    fireEvent.click(await screen.findByRole('button', { name: 'I get it' }))
    await screen.findByText('home screen')
    expect(JSON.parse(sessionStorage.getItem('goalpost.videoDeferred') ?? '[]')).toEqual([WEEK])
  })
})
