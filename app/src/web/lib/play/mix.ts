// The made-up sentences of Mix it up, a game that's gone. The deck still has them: a phone with an older version plays it, and a
// flag about one of them needs its words.
import type { Deck, Pattern, PatternSentence } from '@shared/content'

/** A made-up sentence by its id (a flag's `noteId`), with the frame it's from. The build names it after the sentence itself: changed since, and it isn't found. */
export function findSentence(deck: Pick<Deck, 'patterns'>, id: string): { pattern: Pattern; sentence: PatternSentence } | undefined {
  for (const pattern of deck.patterns ?? []) {
    const sentence = pattern.items.find((s) => s.id === id)
    if (sentence) return { pattern, sentence }
  }
}
