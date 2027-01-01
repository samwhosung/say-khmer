// When a phrase comes back (decisions/0027). Due dates say when a card is ready; this says when it's shown. A phrase somebody
// had rests for two whole days in every form (hearing, saying, answering with it), a card they missed comes on its own day, and no
// card is kept waiting by its phrase longer than a week. All of it is worked out from the answers, so every device agrees, and no due date changes.
import type { Settings } from '@shared/api'
import { dayStart, nextDayStart } from './day'
import type { CardState, ReviewEntry } from './scheduler'

/** Whole days without a phrase after a day with it: had on Monday, back on Thursday at the earliest. */
export const REST_DAYS = 2
/** A due card is kept waiting by its phrase this many days at most: an answer like "OK, sure" belongs to many phrases, and one of them was always just up. */
export const WAIT_MOST_DAYS = 7
const DAY_MS = 86_400_000

type DayHour = Pick<Settings, 'dayStartsAtHour'>

/** Whether there was a Not yet on the last study day among these answers of one card. */
export function missedLast(history: readonly ReviewEntry[], settings: DayHour): boolean {
  const last = history.at(-1)
  if (!last) return false
  const day = dayStart(last.at, settings)
  for (let i = history.length - 1; i >= 0 && history[i].at >= day; i--) if (history[i].rating === 1) return true
  return false
}

/**
 * Until when a due card can be kept waiting: a week from the first day its phrase was had while it was due. Days off don't use that
 * up, or after two weeks away both sides of a phrase would come on two days in a row. `had`: when its phrase, or one it shares its
 * answer with, was answered.
 */
function waitsUntil(s: CardState, had: readonly number[], settings: DayHour): number {
  const dueDay = dayStart(s.due!, settings)
  return Math.max(s.due!, Math.min(...had.filter((at) => at >= dueDay))) + WAIT_MOST_DAYS * DAY_MS
}

/** When a card in review is shown again. `had`: as for waitsUntil. */
export function comesBack(s: CardState, had: readonly number[], settings: DayHour): number {
  if (!had.length || missedLast(s.history, settings)) return s.due!
  const rested = new Date(dayStart(Math.max(...had), settings))
  rested.setDate(rested.getDate() + REST_DAYS + 1)
  return Math.max(s.due!, Math.min(rested.getTime(), waitsUntil(s, had, settings)))
}

/**
 * The day on which each of a phrase's cards comes next if all goes right, for its page: one card of it a day, and after that one the
 * others rest again. `cards`: its cards in review. `had`: when any card of it was answered.
 */
export function comingDays(cards: readonly CardState[], had: readonly number[], settings: DayHour, now: number): Map<CardState, number> {
  const days = new Map<CardState, number>()
  const answered = [...had]
  // Nothing more of it comes on a day with an answer to it.
  let from = had.some((at) => at >= dayStart(now, settings)) ? nextDayStart(now, settings) : dayStart(now, settings)
  for (let left = [...cards]; left.length; ) {
    const day = Math.max(from, Math.min(...left.map((s) => dayStart(comesBack(s, answered, settings), settings))))
    const [{ state }] = oneOfEach(left.flatMap((s) => readyBy(nextDayStart(day, settings), s, [s.card.noteId], answered, settings) ?? []), new Set())
    days.set(state, day)
    answered.push(day)
    left = left.filter((s) => s !== state)
    from = nextDayStart(day, settings)
  }
  return days
}

export interface Due {
  state: CardState
  /** The phrases it shows or gives away. */
  notes: readonly string[]
  missed: boolean
  /** It has waited as long as it may. */
  waited: boolean
}

/** What can come before `tomorrow` out of a card that's due, or null while its phrase rests. */
export function readyBy(tomorrow: number, state: CardState, notes: readonly string[], had: readonly number[], settings: DayHour): Due | null {
  if (comesBack(state, had, settings) >= tomorrow) return null
  return { state, notes, missed: missedLast(state.history, settings), waited: waitsUntil(state, had, settings) < tomorrow }
}

/**
 * One card of a phrase a day, out of those that may come: one that has waited as long as it may, else one they missed, else the
 * one due for longest. Adds their phrases to `touched`, where the ones answered today are already, so nothing takes their place.
 */
export function oneOfEach(due: readonly Due[], touched: Set<string>): Due[] {
  const rank = (d: Due) => (d.waited ? 0 : d.missed ? 1 : 2)
  return [...due]
    .sort((a, b) => rank(a) - rank(b) || a.state.due! - b.state.due! || a.state.card.order - b.state.card.order)
    .filter((d) => {
      if (d.notes.some((n) => touched.has(n))) return false
      d.notes.forEach((n) => touched.add(n))
      return true
    })
}
