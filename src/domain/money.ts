const MINUS = '−'

/** Parse keypad input ("14", "12.5", "12.") into integer millimes; null when invalid. */
export function parseDT(input: string): number | null {
  if (!/^\d*\.?\d*$/.test(input)) return null
  const [whole = '', dec = ''] = input.split('.')
  if (whole === '' && dec === '') return null
  if (dec.length > 3) return null
  const w = whole === '' ? 0 : parseInt(whole, 10)
  const d = dec === '' ? 0 : parseInt(dec.padEnd(3, '0'), 10)
  return w * 1000 + d
}

/** Format integer millimes as DT, e.g. "12,300 DT", "12.5 DT", "−14 DT". */
export function formatDT(m: number, opts?: { sign?: boolean }): string {
  const abs = Math.abs(Math.round(m))
  const whole = Math.floor(abs / 1000)
  const frac = abs % 1000
  let s = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  if (frac !== 0) s += '.' + frac.toString().padStart(3, '0').replace(/0+$/, '')
  const prefix = m < 0 ? MINUS : opts?.sign && m > 0 ? '+' : ''
  return `${prefix}${s} DT`
}
