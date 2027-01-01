import { expect, it } from 'vitest'
import { DEFAULT_SETTINGS, NEW_PERSON, type StudyEvent } from '@shared/api'
import type { Deck } from '@shared/content'
import type { EventLog } from '@web/lib/events'
import { computeStates } from '@web/lib/scheduler'
import { basicSounds, CARDS_AHEAD, cardSounds, ownSounds, soundsForToday, soundsForTomorrow } from '@web/lib/nextSounds'
import { cardWords } from '@web/components/word/cardWords'
import { deck, dialogue } from './fixtures/deck'

const at = (day: number, h: number) => new Date(2026, 0, day, h).getTime()
const settings = { ...DEFAULT_SETTINGS, newPerDay: 15 }
/** 100 phrases, each with sounds of its own. */
const long: Deck = {
  ...deck,
  sayDelay: 1000,
  notes: Array.from({ length: 100 }, (_, i) => ({ ...deck.notes[1], id: `p${i}`, dir: 'LS' as const, pos: i, audio: `a${i}.mp3`, audioSlow: `s${i}.mp3`, sayAudio: undefined, sayAudioSlow: undefined, note: undefined, reply: undefined })),
}
let n = 0
const event = (cardId: string, time: number): StudyEvent => ({ id: `e${++n}`, cardId, kind: 'review', rating: 3, at: time, deviceId: 'd' })
const log = (events: StudyEvent[]): EventLog => ({ events, unsynced: new Set(), version: 1, loaded: true })

it('after a session: what comes back tomorrow and tomorrow’s new phrases, not the ones after, and no slow ones', () => {
  // Learned today (two Got its each): they come back within days; p0 to p14 are today's new ones.
  const today = Array.from({ length: 15 }, (_, i) => [event(`p${i}:listen`, at(10, 9) + i), event(`p${i}:listen`, at(10, 9) + 700_000 + i)]).flat()
  const files = soundsForTomorrow({ deck: long, log: log(today), settings }, at(10, 10))
  for (const i of [15, 20, 29]) expect(files).toContain(`a${i}.mp3`)
  expect(files.filter((f) => f.startsWith('s'))).toEqual([])
  expect(files).not.toContain('a50.mp3')
  expect(new Set(files).size).toBe(files.length)
})

it('at five a day: the new phrases of the next days as well', () => {
  const files = soundsForTomorrow({ deck: long, log: log([]), settings: { ...settings, newPerDay: 5 } }, at(10, 10))
  expect(files).toEqual(expect.arrayContaining(['a0.mp3', 'a4.mp3', 'a5.mp3', 'a29.mp3']))
  expect(files).toHaveLength(CARDS_AHEAD)
})

it('never more than about a day of cards, however much is due', () => {
  const old = Array.from({ length: 90 }, (_, i) => [event(`p${i}:listen`, at(1, 9) + i), event(`p${i}:listen`, at(1, 9) + 700_000 + i)]).flat()
  const files = soundsForTomorrow({ deck: long, log: log(old), settings }, at(10, 10))
  expect(files).toHaveLength(CARDS_AHEAD)
})

it('however much there is to tap on the first cards, the last one has its own sound', () => {
  const full = { ...long, notes: long.notes.map((x, i) => ({ ...x, note: Array.from({ length: 5 }, (_, j) => ({ km: 'x', r: 'x', audio: `bit${i}-${j}.mp3` })) })) }
  const files = soundsForTomorrow({ deck: full, log: log([]), settings }, at(10, 10))
  expect(files).toEqual(expect.arrayContaining(['a0.mp3', 'a29.mp3', 'bit0-4.mp3']))
  expect(files).toHaveLength(90)
})

it('a conversation brings every line, at both speeds', () => {
  expect(cardSounds(deck, dialogue, 'listen')).toEqual(expect.arrayContaining(dialogue.lines!.flatMap((l) => [l.audio, l.audioSlow])))
})

it('a card brings what its answer side can play: the question it answers, what would be right too, the pieces and the note of the answer', () => {
  const sounds = (id: string) => ({ audio: `${id}.mp3`, audioSlow: `${id}-slow.mp3` })
  const piece = (id: string) => ({ chunks: [{ km: id, r: id, audio: `${id}-piece.mp3` }], note: [{ km: id, r: id, audio: `${id}-bit.mp3` }] })
  const plain = { ...deck.notes[1], sayAudio: undefined, sayAudioSlow: undefined, note: undefined, reply: undefined, same: undefined, chunks: undefined }
  const question = { ...plain, ...sounds('question'), ...piece('question'), id: 'question', r: 'question', reply: { km: '', r: 'answer', en: '', ...sounds('answer'), noteId: 'answer', also: ['other'] } }
  const answer = { ...plain, ...sounds('answer'), ...piece('answer'), id: 'answer', r: 'answer', lead: { answers: 'question' }, same: ['twin'] }
  const notes = [question, answer, { ...plain, ...sounds('other'), id: 'other', r: 'other' }, { ...plain, ...sounds('twin'), id: 'twin', r: 'twin' }]
  const d = { ...deck, notes } as unknown as Deck
  const both = (...ids: string[]) => ids.flatMap((id) => [`${id}.mp3`, `${id}-slow.mp3`])
  expect(cardSounds(d, d.notes[1], 'say').sort()).toEqual([...both('answer', 'question', 'twin'), 'answer-bit.mp3', 'answer-piece.mp3'].sort())
  expect(cardSounds(d, d.notes[0], 'reply').sort()).toEqual([...both('question', 'answer', 'other'), 'answer-bit.mp3', 'answer-piece.mp3'].sort())
  expect(cardSounds(d, d.notes[0], 'reply', { slow: false }).filter((f) => f.includes('slow'))).toEqual([])
})

it('the words of an answer side: of every phrase on it and of its note, each in the voice that says it there', () => {
  const word = (km: string) => ({ km, r: km, g: km })
  const plain = { ...deck.notes[1], sayAudio: undefined, sayAudioSlow: undefined, note: undefined, reply: undefined, same: undefined, chunks: undefined, lead: undefined }
  const question = { ...plain, id: 'question', r: 'question', audio: 'q.mp3', spk: 'f', words: [word('a'), word('b')], reply: { km: '', r: 'answer', en: '', audio: 'x.mp3', words: [word('c')], noteId: 'answer' } }
  const answer = { ...plain, id: 'answer', r: 'answer', audio: 'x.mp3', spk: 'm', words: [word('c')], lead: { answers: 'question' }, note: [{ t: 'Or ' }, { km: 'd', r: 'd', audio: 'd.mp3' }] }
  const lexicon = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((km) => [km, { ...word(km), audio: `${km}-f.mp3`, audioM: `${km}-m.mp3` }]))
  const d = { ...deck, notes: [question, answer], lexicon } as unknown as Deck
  for (const [note, kind] of [[d.notes[0], 'reply'], [d.notes[1], 'say']] as const) {
    const words = cardWords(d, note, kind)
    expect(new Set(words.map((f) => f[0]))).toEqual(new Set(['a', 'b', 'c', 'd']))
    expect(words).toEqual(expect.arrayContaining(['a-f.mp3', 'b-f.mp3']))
  }
})

it('on Today: only what today’s cards play by themselves', () => {
  const now = at(10, 9)
  const today = (newPerDay: number) => soundsForToday({ deck: long, log: log([]), settings: { ...settings, newPerDay }, now, states: computeStates(long, [], settings, now) })
  expect(today(5)).toEqual(['a0.mp3', 'a1.mp3', 'a2.mp3', 'a3.mp3', 'a4.mp3'])
  expect(today(15)).toHaveLength(15)
})

it('what a card plays by itself: his own voice where he says it, both sides of a reply card, a conversation’s lines', () => {
  const note = { ...deck.notes[1], audio: 'hers.mp3', sayAudio: 'his.mp3', sayAudioSlow: 'his-slow.mp3', reply: { km: 'បាទ', r: 'baat', en: 'Yes.', audio: 'reply.mp3' } }
  expect(ownSounds(note, 'listen')).toEqual(['hers.mp3'])
  expect(ownSounds(note, 'say')).toEqual(['his.mp3'])
  expect(ownSounds(note, 'reply')).toEqual(['hers.mp3', 'reply.mp3'])
  expect(ownSounds(dialogue, 'listen')).toEqual(dialogue.lines!.map((l) => l.audio))
})

it('with minutes a day, as many sounds as with a number', () => {
  const files = soundsForTomorrow({ deck: long, log: log([]), settings: { ...settings, ...NEW_PERSON } }, at(10, 10))
  expect(files).toHaveLength(CARDS_AHEAD)
})

it('the basics: the emergency phrases, how the course starts for everyone, then how each of his topics starts, in turn, in his own voice and within 2 MB', () => {
  const his = long.notes.map((n, i) => ({ ...n, sayAudio: `his${i}.mp3`, sayAudioSlow: `his-slow${i}.mp3`, ...(i === 51 && { adult: true as const }) }))
  const topic = (id: string, from: number, n: number) => ({ id, emoji: '', title: id, blurb: '', first: Array.from({ length: n }, (_, i) => `p${from + i}`) })
  const d: Deck = { ...long, notes: his, emergency: [{ label: 'Help', notes: ['p90', 'p91'] }], topics: [topic('bar', 50, 3), topic('kids', 70, 2), topic('work', 80, 5)] }
  const files = (of: number[]) => of.map((i) => `his${i}.mp3`)
  const everyone = files([90, 91, ...Array.from({ length: 40 }, (_, i) => i)])
  expect(basicSounds(d, { topics: ['kids', 'bar'] })).toEqual([...everyone, ...files([50, 70, 52, 71])]) // 51 is hidden from him
  expect(basicSounds(d, { topics: ['bar'], adult: true })).toContain('his51.mp3')
  expect(basicSounds(d, {})).toEqual(everyone)
  const many = { ...d, notes: Array.from({ length: 400 }, (_, i) => ({ ...his[0], id: `p${i}`, pos: i, sayAudio: `his${i}.mp3` })), topics: [topic('a', 40, 150), topic('b', 190, 150)] }
  expect(basicSounds(many, { topics: ['a', 'b'] })).toHaveLength(150)
})
