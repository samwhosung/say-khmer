// The sounds of a round's cards and of a whole set: normal and slow ones, and every word, so that all of it plays without a signal.
import { dialogueAudio, isDialogue, type CardKind, type Deck, type Note, type Pack } from '@shared/content'
import { cardSounds, ownSounds } from '../../lib/nextSounds'
import { asksAnswer, packNotes, packSounds, sideOf } from '../../lib/play/packs'
import { cardWords } from '../word/cardWords'

interface Card {
  note: Note
  kind: CardKind
}

/** What these cards can play: first what each plays by itself, then the slow ones and what else there is to tap, the single words last. */
export function soundsOf(deck: Deck, cards: readonly Card[]): string[] {
  const all = (of: (card: Card) => string[]) => cards.flatMap(of)
  return [
    ...new Set([
      ...all(({ note, kind }) => ownSounds(note, kind)),
      ...all(({ note, kind }) => (isDialogue(note) ? dialogueAudio(note, true) : cardSounds(deck, note, kind))),
      ...all(({ note, kind }) => cardWords(deck, note, kind)),
    ]),
  ]
}

/** What a set's page and its warm-up can play. */
export function setSounds(deck: Deck, pack: Pack): string[] {
  const cards = packNotes(deck, pack).flatMap((note): Card[] => {
    const card = { note, kind: isDialogue(note) ? ('listen' as const) : sideOf(pack, note) }
    return asksAnswer(pack, note) ? [card, { note, kind: 'reply' }] : [card]
  })
  return [...new Set([...packSounds(deck, pack), ...soundsOf(deck, cards)])]
}
