import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type StudyEvent } from '@shared/api'
import type { Deck, Note } from '@shared/content'
import { withoutAdult } from '@web/lib/adult'
import { isReady, type PlayData } from '@web/lib/play/data'
import { metFrom, type Met } from '@web/lib/play/met'
import { packProgress, warmUpNotes } from '@web/lib/play/packs'
import { conversations, hasPart, readyPart } from '@web/lib/play/part'
import { computeStates } from '@web/lib/scheduler'
import { deck as fixture, deckWithDialogue, dialogue, withLevels } from '../fixtures/deck'

const NOW = new Date(2026, 0, 20, 12).getTime()
let seq = 0
const event = (cardId: string, kind: StudyEvent['kind'] = 'review'): StudyEvent => ({
  id: `e${++seq}`,
  cardId,
  kind,
  at: NOW - 86_400_000 + seq,
  deviceId: 'd',
  ...(kind === 'review' && { rating: 3 as const }),
})
const met = (deck: Deck, events: StudyEvent[], settings = DEFAULT_SETTINGS): Met =>
  metFrom({ deck, settings, states: computeStates(deck, events, settings, NOW) })
/** He has met exactly these. */
const metAll = (deck: Deck, ids = deck.notes.map((n) => n.id)) => met(deck, ids.map((id) => event(`${id}:${deck.notes.find((n) => n.id === id)!.dir.includes('L') ? 'listen' : 'say'}`)))

const phrases = (n: number, extra: (i: number) => Partial<Note> = () => ({})): Note[] =>
  Array.from({ length: n }, (_, i) => ({ ...fixture.notes[1], id: `n${i}`, pos: i, km: `w${i}`, ...extra(i) }))
const withNotes = (notes: Note[], more: Partial<Deck> = {}): Deck => ({ ...fixture, notes, ...more })

describe('what he has met', () => {
  it('is what he has answered, by listening or by saying it; words from the chips, or the word itself', () => {
    const m = met(deckWithDialogue, [event('hello:listen'), event('water:say'), event('dlg-water:listen')])
    expect([...m.notes]).toEqual(['hello', 'water', 'dlg-water'])
    expect(m.seen).toEqual(m.notes)
    // A conversation teaches no words of its own.
    expect([...m.words]).toEqual(['សុខ', 'សប្បាយ', 'ទឹក'])
  })

  it('a phrase only lined up, or skipped by his level, is not met', () => {
    const deck = withLevels(fixture, 5)
    const m = met(deck, [event('coffee:listen', 'prioritize'), event('softer:listen')], { ...DEFAULT_SETTINGS, levels: { km: 1 } })
    expect([...m.seen]).toEqual(['softer'])
    expect([...m.notes]).toEqual(['softer'])
    // But he says he knows it, and its words.
    expect([...m.known].sort()).toEqual(['hello', 'massage-good', 'so-comfy', 'softer', 'thanks', 'water'])
    expect(m.words.has('អរគុណ')).toBe(true)
  })

  it('what his level left out of a topic he didn’t pick is not his', () => {
    const deck = withLevels({ ...fixture, notes: fixture.notes.map((n) => (n.id === 'so-comfy' ? { ...n, topic: 'massage' } : n)) }, 5, 7)
    const known = (topics: string[]) => met(deck, [], { ...DEFAULT_SETTINGS, levels: { km: 2 }, topics }).known.has('so-comfy')
    expect([known([]), known(['massage'])]).toEqual([false, true])
  })

  it('a phrase with a hidden card never comes up, but he still knows its words', () => {
    const m = met(fixture, [event('hello:listen'), event('hello:say', 'suspend'), event('thanks:listen')])
    expect([...m.notes]).toEqual(['thanks'])
    expect(m.seen.has('hello')).toBe(true)
    expect(m.words.has('សុខ')).toBe(true)
    // Shown again: back in the games.
    expect(met(fixture, [event('hello:listen'), event('hello:say', 'suspend'), event('hello:say', 'unsuspend')]).notes.has('hello')).toBe(true)
  })
})

describe('Your part', () => {
  it('is there from the first conversation he has met that has a role for him', () => {
    const lines = dialogue.lines!.map((l) => ({ ...l, you: l.who === 'you' }))
    const yours: Note = { ...dialogue, lines, practice: { turn: 11 } }
    const listenOnly: Note = { ...dialogue, id: 'dlg-listen', lines }
    const deck = withNotes([...fixture.notes, yours, listenOnly])
    expect(readyPart(deck, metAll(deck, ['hello', 'dlg-listen']))).toBe(false)
    expect(conversations(deck, metAll(deck)).map((n) => n.id)).toEqual(['dlg-water'])
    expect(readyPart(deck, metAll(deck))).toBe(true)
  })
})

describe('Heading out', () => {
  const pack = { id: 'out', emoji: '', title: '', blurb: '', cover: 'n0', notes: ['n3', 'gone', 'n1', 'n2'] }
  const deck = withNotes(phrases(5), { packs: [pack] })

  it('keeps the set’s order; a hidden phrase counts as met but isn’t warmed up', () => {
    const m = met(deck, [event('n1:listen'), event('n3:listen'), event('n2:listen'), event('n2:say', 'suspend')])
    expect(packProgress(deck, pack, m)).toEqual({ met: 3, total: 3 })
    expect(warmUpNotes(deck, pack, m).map((n) => n.id)).toEqual(['n3', 'n1'])
    expect(isReady.packs({ deck, met: m })).toBe(true)
    expect(isReady.packs({ deck: fixture, met: m })).toBe(false)
  })
})

describe('the real decks', () => {
  const read = (file: string): Deck | null => {
    try {
      return JSON.parse(readFileSync(new URL(`../../../content/${file}`, import.meta.url), 'utf8')) as Deck
    } catch {
      return null // not built here
    }
  }
  const ready = (deck: Deck, first: number) => {
    const notes = [...deck.notes].sort((a, b) => a.pos - b.pos).slice(0, first)
    const d: PlayData = { deck, met: metAll(deck, notes.map((n) => n.id)) }
    return (['packs', 'part', 'prices'] as const).filter((g) => isReady[g](d))
  }
  const [km, woman, en] = [read('deck.json'), read('deck-woman.json'), read('deck-en.json')]

  it.runIf(km?.packs)('every game is open within a month, adult phrases or not', () => {
    for (const deck of [km!, withoutAdult(km!)]) expect(ready(deck, 450)).toEqual(['packs', 'part', 'prices'])
  })

  it.runIf(en)('Say English: the same', () => {
    expect(ready(en!, 450)).toEqual(['packs', 'part', 'prices'])
  })

  // Your part needs them: a clean-up of the deck that takes the turns away would empty it, in the old app too.
  it.runIf(km && en)('nearly every conversation with a line of his has his part', () => {
    for (const deck of [km, woman, en]) {
      const his = (deck?.notes ?? []).filter((n) => n.lines?.some((l) => l.you))
      expect(his.filter(hasPart).length, deck?.learner ?? deck?.course).toBeGreaterThanOrEqual(0.9 * his.length)
    }
  })
})
