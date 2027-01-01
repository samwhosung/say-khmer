// The sounds of the words a card's answer side opens: each has its sheet, which says it.
import { isDialogue, type CardKind, type Deck, type Note } from '@shared/content'
import { getNote } from '../../lib/content'
import { othersOn } from '../../lib/nextSounds'
import { phraseOf, replyOf } from '../Phrase'
import { chipsOf, wordClip } from './tap'

/** Every word of every phrase on it, in the voice that says it there, and those of its note. */
export function cardWords(deck: Deck, note: Note, kind: CardKind): string[] {
  const { also, question } = othersOn(deck, note, kind)
  const phrases = isDialogue(note) ? note.lines : [phraseOf(note, kind), replyOf(note), ...also.map((n) => phraseOf(n, 'say')), question && phraseOf(question, 'listen')]
  // An answer card has the answer's own note, if there is one (ReplyBack).
  const own = kind === 'reply' && note.reply?.noteId ? getNote(deck, note.reply.noteId) : undefined
  const bits = (own?.note ?? note.note ?? []).flatMap((s) => ('t' in s ? [] : [{ km: 'km' in s ? s.km : '', r: 'km' in s ? s.r : s.en, words: s.words, spk: undefined }]))
  return [...new Set([...phrases, ...bits].flatMap((p) => (p ? chipsOf(deck, p).flatMap((w) => wordClip(deck, { km: w.km, spk: p.spk }) ?? []) : [])))]
}
