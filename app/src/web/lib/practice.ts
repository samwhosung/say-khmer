// Which new practice cards (decisions/0009) come today: "Answer them", the one kind daily study asks (isDaily). The scheduler
// says which ones are ready; this puts them in the day's order. The same answers and day give the same cards on every device.
import type { Note } from '@shared/content'
import type { CardState } from './scheduler'

/** What the learner answers on a card, to keep like ones apart. */
export interface Answer {
  /** The whole answer as letters only: the same words are the same answer, whichever phrase they come from. */
  answer: string
  /** How it begins ("sure" of "Sure, go ahead"), up to the first pause. */
  opens: string
}

export interface PracticeCandidate extends Answer {
  state: CardState
  theme: string
  /** He missed the phrase lately, or keeps missing it. */
  hard: boolean
  /** He has known the phrase well for over a month. */
  easy: boolean
  /** Notes it shares its answer with: never two on one day. */
  notes: string[]
  /** Its place among the hand-picked ones that come first (Reply.rank). */
  best?: number
}

export interface PracticePlan {
  limit: number
  /** Practice cards already started today, by theme. */
  themes: ReadonlyMap<string, number>
  /** Notes studied today. Picked cards add theirs. */
  touched: Set<string>
  /** Where his level starts, on the card order scale (0 = the beginning). */
  start: number
  /** The answers of those started before today, oldest first, as far back as one still counts (SAME_ANSWER_DAYS). */
  before: readonly Answer[]
  /** The answers of those started today. */
  today: readonly Answer[]
}

/** At most this many a day from one theme. */
const MAX_PER_THEME = 2
/** An answer isn't asked for again while it's among this many new ones… */
const SAME_ANSWER_CARDS = 10
/** …unless that is longer ago: where few cards are ready, and all with the same answer, they'd never come. */
export const SAME_ANSWER_DAYS = 21

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')

/** As the learner reads it, so that it's the same rule in both apps. */
export function answerOf(note: Note | undefined): Answer {
  const r = note?.reply?.r ?? ''
  return { answer: letters(r), opens: letters(r.split(/[,.!?;]/)[0]) }
}

/**
 * First what he lined up himself, then phrases he finds hard, then the rest, and last the ones he has known well for a month.
 * Among those alike, the hand-picked ones first, then by usefulness: deck order, counted from where his level starts, so
 * phrases it skipped come nearest first, not from hello.
 *
 * "OK, sure" answers some forty questions of the deck. So an answer doesn't come back among the next ten new cards, and no two
 * of a day begin alike, unless he lined them up. Where nothing else is ready, the place stays empty.
 */
export function pickPractice(ready: PracticeCandidate[], plan: PracticePlan): CardState[] {
  const distance = (c: PracticeCandidate) => Math.abs(c.state.card.order - plan.start)
  const rank = (c: PracticeCandidate) => (c.hard ? 0 : c.easy ? 2 : 1)
  const sorted = [...ready].sort(
    (a, b) =>
      (b.state.prioritizedAt ?? -1) - (a.state.prioritizedAt ?? -1) ||
      rank(a) - rank(b) ||
      (a.best ?? Number.MAX_SAFE_INTEGER) - (b.best ?? Number.MAX_SAFE_INTEGER) ||
      distance(a) - distance(b) ||
      a.state.card.order - b.state.card.order ||
      (a.state.card.id < b.state.card.id ? -1 : 1),
  )
  const themes = new Map(plan.themes)
  // The last ten as they were this morning, and all of today's on top: counted on from every answer, a place would come free
  // in the middle of the day, and the day's cards would change under him.
  const lately = new Set(plan.before.slice(-SAME_ANSWER_CARDS).map((x) => x.answer))
  const today = [...plan.today]
  const echo = (c: PracticeCandidate) =>
    !c.state.prioritized && !!c.answer && (lately.has(c.answer) || today.some((x) => x.answer === c.answer || (!!c.opens && x.opens === c.opens)))
  const out: CardState[] = []
  const take = (c: PracticeCandidate): void => {
    if (out.length >= plan.limit || out.includes(c.state)) return
    if ((themes.get(c.theme) ?? 0) >= MAX_PER_THEME || c.notes.some((n) => plan.touched.has(n)) || echo(c)) return
    out.push(c.state)
    today.push(c)
    themes.set(c.theme, (themes.get(c.theme) ?? 0) + 1)
    c.notes.forEach((n) => plan.touched.add(n))
  }
  for (const c of sorted) take(c)
  return out
}
