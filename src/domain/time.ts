import { format } from 'date-fns'

/** Local ISO datetime without timezone, e.g. "2026-11-30T13:20:00". */
export function nowLocalISO(d: Date = new Date()): string {
  return format(d, "yyyy-MM-dd'T'HH:mm:ss")
}
