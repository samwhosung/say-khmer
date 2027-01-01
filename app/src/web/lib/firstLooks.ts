// The first looks at new phrases of the running study day (lib/studySession.ts), in memory only: nothing is logged.
import type { Settings } from '@shared/api'
import { dayStart } from './day'

let looks: { day: number; notes: ReadonlyMap<string, number> } = { day: 0, notes: new Map() }

/** Phrases met with a first look on the study day of `now`, by note id, and when. Shared by the day's sessions. */
export const metOn = (now: number, settings: Pick<Settings, 'dayStartsAtHour'>): ReadonlyMap<string, number> =>
  looks.day === dayStart(now, settings) ? looks.notes : new Map()

/** `at` null: taken back. */
export function setMet(noteId: string, at: number | null, now: number, settings: Pick<Settings, 'dayStartsAtHour'>): void {
  const notes = new Map(metOn(now, settings))
  if (at === null) notes.delete(noteId)
  else notes.set(noteId, at)
  looks = { day: dayStart(now, settings), notes }
}

/** Tests only. */
export const resetMet = (): void => void (looks = { day: 0, notes: new Map() })
