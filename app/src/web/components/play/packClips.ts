// The sounds of a round's cards and of a whole set: normal and slow ones, and every word, so that all of it plays without a signal.
import { dialogueAudio, isDialogue, type CardKind, type Deck, type Note, type Pack } from '@shared/content'
import { cardSounds, ownSounds } from '../../lib/nextSounds'
import { asksAnswer, packNotes, packSounds, sideOf } from '../../lib/play/packs'
import { cardWords } from '../word/cardWords'

interface Card {
  note: Note
  kind: CardKind
}

/** What each of these cards plays by itself, then the slow ones and what else there is to tap. */
const phrasesOf = (deck: Deck, cards: readonly Card[]): string[] => [
  ...cards.flatMap(({ note, kind }) => ownSounds(note, kind)),
  ...cards.flatMap(({ note, kind }) => (isDialogue(note) ? dialogueAudio(note, true) : cardSounds(deck, note, kind))),
]

/** What these cards can play, the single words last. */
export const soundsOf = (deck: Deck, cards: readonly Card[]): string[] => [
  ...new Set([...phrasesOf(deck, cards), ...cards.flatMap(({ note, kind }) => cardWords(deck, note, kind))]),
]

/** What a set's page saves, for the page and any warm-up. Without the single words, half of the clips: whoever only looks through the sets shouldn't pay for them, and a warm-up fetches its own. */
export function setSounds(deck: Deck, pack: Pack): string[] {
  const cards = packNotes(deck, pack).flatMap((note): Card[] => {
    const card = { note, kind: isDialogue(note) ? ('listen' as const) : sideOf(pack, note) }
    return asksAnswer(pack, note) ? [card, { note, kind: 'reply' }] : [card]
  })
  return [...new Set([...packSounds(deck, pack), ...phrasesOf(deck, cards)])]
}
