// "Also works": other phrases that are right too, on the answer side of a say and a reply card.
import { useMemo } from 'react'
import { type Deck, type Note } from '@shared/content'
import { getNote, useDeck } from '../../lib/content'
import { useT } from '../../lib/i18n'
import { BoxText } from '../BoxRow'
import { Bubble, BubbleLabel } from '../Bubble'
import { phraseOf } from '../Phrase'
import { CardPhrase } from './SoundTrouble'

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

/** Say card: phrases with the same English, equally right (`note.same`), as a row of its box. */
export function useAlsoRight(note: Note, asked: boolean): Note[] {
  const { deck } = useDeck()
  return asked && deck && note.same ? otherWays(deck, note.same, note.r) : []
}

export function AlsoRight({ notes }: { notes: Note[] }) {
  const t = useT('study').faces
  return (
    <BoxText label={t.alsoWorks}>
      {notes.map((n) => (
        <CardPhrase key={n.id} of={phraseOf(n, 'say')} whose="his" />
      ))}
    </BoxText>
  )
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

/** Under his answer, as more bubbles of his, only outlined: always as wide, so that opening one doesn't push its words aside. */
export function AlsoAnswers({ note }: { note: Note }) {
  const { deck } = useDeck()
  const t = useT('study').faces
  const notes = useMemo(() => (deck ? otherWays(deck, otherAnswers(deck, note), note.reply?.r) : []), [deck, note])
  return notes.map((n, i) => (
    <Bubble key={n.id} by="also" className="w-[calc(100%-24px)] px-3 py-1.5 low:w-full">
      <CardPhrase of={phraseOf(n, 'say')} whose="his" lead={i === 0 && <BubbleLabel>{t.alsoWorks}</BubbleLabel>} />
    </Bubble>
  ))
}
