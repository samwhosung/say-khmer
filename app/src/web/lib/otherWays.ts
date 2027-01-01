// Other phrases that are right too, on a say card and on an answer card: which ones, and how many.
import type { Deck, Note } from '@shared/content'
import { getNote } from './content'

/** More than two would be a list to read, and he has just said one of them or something else. */
const MAX = 2

/** Two notes can have the same words ("How many people?" at the hotel and at the table): those are never another way to say it. */
export function otherWays(deck: Deck, ids: string[], shown?: string): Note[] {
  const said = new Set([shown?.toLowerCase()])
  return ids
    .flatMap((id) => getNote(deck, id) ?? [])
    .filter(({ r }) => !said.has(r.toLowerCase()) && said.add(r.toLowerCase()))
    .slice(0, MAX)
}

/**
 * Reply card: other answers to it, "Not yet" beside "Yes". First the ones picked by hand, whatever topic they're from; then the
 * deck's own answers to this question, but not the ones that are only a part of the answer shown, nor one from a topic of its own
 * ("I'm off to teach"), which he may not have picked.
 */
export function otherAnswers(deck: Deck, note: Note): string[] {
  const shown = note.reply?.r.toLowerCase() ?? ''
  const found = deck.notes.filter((n) => n.lead?.answers === note.id && (!n.topic || n.topic === note.topic) && !shown.includes(n.r.toLowerCase()))
  return [...new Set([...(note.reply?.also ?? []), ...found.map((n) => n.id)])]
}
