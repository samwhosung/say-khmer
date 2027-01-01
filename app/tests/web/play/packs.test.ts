import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isDialogue, type Deck, type Dialogue, type Note, type Pack } from '@shared/content'
import { setSounds, soundsOf } from '@web/components/play/packClips'
import type { Met } from '@web/lib/play/met'
import { drillSets } from '@web/lib/drill'
import { askedIn, ASKED_AFTER, canWarmUp, dealWarmUp, NEW_MAX, nextSet, offeredOn, PACK_DRILL, packSounds, saidToHim, sideOf, WARM_UP, warmedUp } from '@web/lib/play/packs'
import { freshest } from '@web/lib/play/part'
import { seeded } from '@web/lib/play/round'
import { deck as fixture, dialogue } from '../fixtures/deck'

const met = (ids: string[]): Met => ({ seen: new Set(ids), known: new Set(ids), notes: new Set(ids), words: new Set(), hidden: new Set() })
const phrase = (id: string, more: Partial<Note> = {}): Note => ({ ...fixture.notes[1], id, ...more })
const conversation = (id: string, role = true): Dialogue =>
  ({ ...dialogue, id, lines: dialogue.lines!.map((l) => ({ ...l, you: l.who === 'you' })), ...(role && { practice: { turn: 11 } }) }) as Dialogue
const reply = { km: 'a', r: 'a', en: 'a', audio: 'a.mp3' }
const set = (notes: Note[], more: Partial<Pack> = {}): Pack => ({ id: 'p', emoji: '', title: '', blurb: '', cover: 'a', notes: notes.map((n) => n.id), ...more })

describe('Warm up', () => {
  it('a line he only hears, or has an answer to, is said to him; the rest he says', () => {
    const pack = set([])
    expect(saidToHim(pack, phrase('l', { dir: 'L' }))).toBe(true)
    expect(saidToHim(pack, phrase('asked', { dir: 'LS', reply, practice: { reply: 3 } }))).toBe(true)
    expect(saidToHim(pack, phrase('ls', { dir: 'LS' }))).toBe(false)
    expect(saidToHim(pack, phrase('s', { dir: 'S' }))).toBe(false)
    // He asks, they answer.
    expect(saidToHim(pack, phrase('asks', { dir: 'LS', reply: { ...reply, by: 'them' } }))).toBe(false)
  })

  it('a line the set says he hears there is said to him, in that set only', () => {
    const sit = phrase('come-sit-here', { dir: 'LS' })
    expect(saidToHim(set([sit], { hear: [sit.id] }), sit)).toBe(true)
    expect(saidToHim(set([sit]), sit)).toBe(false)
  })

  it('a line the set says is his there is his, answer or not', () => {
    const ready = phrase('ready-yet-q', { dir: 'LS', reply, practice: { reply: 3 } })
    expect(saidToHim(set([ready], { say: [ready.id] }), ready)).toBe(false)
    expect(saidToHim(set([ready]), ready)).toBe(true)
  })

  it('is there from the first day, but never for lines to send', () => {
    const notes = [phrase('a')]
    const there = (pack: Pack, m = met([])) => canWarmUp({ ...fixture, notes, packs: [pack] }, pack, m)
    expect(there(set(notes))).toBe(true)
    expect(there(set(notes, { send: true }))).toBe(false)
    expect(there(set(notes), { ...met([]), hidden: new Set(['a']) })).toBe(false)
  })
})

describe('a round of Warm up', () => {
  /** "look:n1", "say:n1"…, as dealt. */
  const deal = (notes: Note[], m: Met, { asked = [], shown = [], seed = 1, more = {} }: { asked?: string[]; shown?: string[]; seed?: number; more?: Partial<Pack> } = {}) => {
    const pack = set(notes, more)
    return dealWarmUp({ ...fixture, notes, packs: [pack] }, pack, m, { asked, shown }, seeded(seed))
  }
  const names = (steps: ReturnType<typeof deal>) => steps.map((s) => `${s.as}:${s.note.id}`)
  const twenty = Array.from({ length: 20 }, (_, i) => phrase(`n${i}`, { r: `n${i}`, dir: 'S', reply: undefined, practice: undefined }))
  const idsOf = (notes: Note[]) => notes.map((n) => n.id)
  const askedOf = (steps: ReturnType<typeof deal>) => steps.filter((s) => s.as !== 'look').map((s) => s.note.id)

  it('at most ten phrases, in the set’s order; the same seed deals the same round', () => {
    const all = met(idsOf(twenty))
    const round = deal(twenty, all)
    expect(round).toHaveLength(WARM_UP)
    const places = askedOf(round).map((id) => idsOf(twenty).indexOf(id))
    expect(places).toEqual([...places].sort((a, b) => a - b))
    expect(names(deal(twenty, all))).toEqual(names(round))
    expect(names(deal(twenty, all, { seed: 2 }))).not.toEqual(names(round))
  })

  it('a newcomer gets the set’s first five, each shown, then asked three cards on or last', () => {
    expect(names(deal(twenty, met([])))).toEqual(['look:n0', 'look:n1', 'look:n2', 'say:n0', 'look:n3', 'say:n1', 'look:n4', 'say:n2', 'say:n3', 'say:n4'])
    // Among phrases he knows, too.
    const mixed = deal(twenty.slice(0, 9), met(['n0', 'n2', 'n4', 'n5', 'n6', 'n8']))
    expect(names(mixed)).toEqual(['say:n0', 'look:n1', 'say:n2', 'look:n3', 'say:n1', 'say:n4', 'say:n3', 'say:n5', 'say:n6', 'look:n7', 'say:n8', 'say:n7'])
  })

  it('two new ones at the very end have a card in between that waited for them', () => {
    const late = deal(twenty.slice(0, 10), met(idsOf(twenty.slice(3, 8))))
    expect(names(late)).toEqual(['look:n0', 'look:n1', 'look:n2', 'say:n0', 'say:n3', 'say:n1', 'say:n4', 'say:n5', 'say:n6', 'say:n7', 'look:n8', 'look:n9', 'say:n2', 'say:n8', 'say:n9'])
    // With no other new one to wait, the two are shown before the last one he knows.
    expect(names(deal(twenty.slice(0, 4), met(['n0', 'n1'])))).toEqual(['say:n0', 'look:n2', 'look:n3', 'say:n1', 'say:n2', 'say:n3'])
    // With nothing he knows there's nothing to put in between.
    expect(names(deal(twenty.slice(0, 2), met([])))).toEqual(['look:n0', 'look:n1', 'say:n0', 'say:n1'])
  })

  it('the next round brings the others first, then those asked longest ago', () => {
    const all = met(idsOf(twenty))
    const pack = set(twenty)
    const first = askedOf(deal(twenty, all))
    const second = askedOf(deal(twenty, all, { asked: first.map((id) => `${pack.id}:${id}`), seed: 2 }))
    expect(second.filter((id) => first.includes(id))).toEqual([])
    // Closed in the middle: only what it has asked comes later. What another set asked doesn't count.
    const closed = first.slice(0, 4)
    const next = askedOf(deal(twenty.slice(0, 12), met(idsOf(twenty.slice(0, 12))), { asked: ['p:n3', 'p:n1', 'p:n2', 'other:n5'] }))
    expect(next).toEqual(idsOf(twenty.slice(0, 12)).filter((id) => !['n1', 'n2'].includes(id)))
    expect(closed).toHaveLength(4)
  })

  it('a phrase it has shown him is asked the next time, not shown as new again', () => {
    expect(names(deal(twenty.slice(0, 2), met([]), { shown: ['n0'] }))).toEqual(['say:n0', 'look:n1', 'say:n1'])
  })

  it('a hidden phrase stays out', () => {
    expect(askedOf(deal(twenty.slice(0, 3), { ...met(['n0', 'n1', 'n2']), hidden: new Set(['n1']) }))).toEqual(['n0', 'n2'])
  })

  it('a line said to him: he answers it once he has met it; he understands it if it’s new, its card rests, or his answer is still to come', () => {
    const q = (id: string, more: Partial<NonNullable<Note['reply']>> = {}) => phrase(id, { r: id, dir: 'LS', reply: { ...reply, ...more }, practice: { reply: 3 } })
    const notes = [q('open'), q('rests', { rest: true }), q('comes', { noteId: 'his' }), q('same-words', { r: 'his' }), phrase('hears', { r: 'hears', dir: 'L', reply: undefined }), phrase('his', { r: 'his', dir: 'S', reply: undefined })]
    const round = deal(notes, met(idsOf(notes)))
    expect(names(round)).toEqual(['reply:open', 'listen:rests', 'listen:comes', 'listen:same-words', 'listen:hears', 'say:his'])
    // That answer isn't shown to him on the way either.
    expect(round.filter((s) => s.keepsAnswer).map((s) => s.note.id)).toEqual(['comes', 'same-words'])
    expect(names(deal([q('open')], met([])))).toEqual(['look:open', 'listen:open'])
    // What they answer him is no answer of his.
    expect(names(deal([phrase('h', { dir: 'LS', reply: { ...reply, by: 'them' } })], met(['h']), { more: { hear: ['h'] } }))).toEqual(['listen:h'])
  })

  it('the conversation is last: his part where he has met it, otherwise to listen to', () => {
    const notes = [conversation('dlg-role'), phrase('a', { reply: undefined, practice: undefined, dir: 'S' })]
    expect(names(deal(notes, met(['a', 'dlg-role'])))).toEqual(['say:a', 'part:dlg-role'])
    expect(names(deal(notes, met(['a'])))).toEqual(['say:a', 'listen:dlg-role'])
    expect(names(deal([conversation('dlg-listen', false), notes[1]], met(['a', 'dlg-listen'])))).toEqual(['say:a', 'listen:dlg-listen'])
    expect(names(deal(notes, { ...met(['a']), hidden: new Set(['dlg-role']) }))).toEqual(['say:a'])
  })
})

describe('the set on Today', () => {
  const notes = ['a', 'b', 'c'].map((id) => phrase(id))
  const p = (id: string, topic?: string, more: Partial<Pack> = {}) => set(notes, { id, ...(topic && { topic }), ...more })
  const deck: Deck = { ...fixture, notes, packs: [p('first-days'), p('eating-out'), p('texts', 'love', { send: true }), p('date', 'love'), p('lights-off', 'love', { adult: true }), p('parents', 'love'), p('class', 'school')] }
  /** What a phone shows from day to day; `done`: the sets he goes through on a day, after seeing the card. */
  const days = (n: number, topics?: string[], done: Record<number, string[]> = {}) => {
    const offered: string[] = []
    const used: string[] = []
    return Array.from({ length: n }, (_, day) => {
      const pack = nextSet(deck, topics, met([]), used, day, offered)
      if (pack) offered.push(offeredOn(day, pack))
      used.push(...(done[day] ?? []).map((id) => warmedUp(p(id))))
      return pack?.id
    })
  }

  it('another one each day, by turns one of his topics’ and one of everyone’s; without a topic, everyone’s', () => {
    expect(days(7, ['love', 'school'])).toEqual(['date', 'first-days', 'class', 'eating-out', 'parents', 'first-days', 'date'])
    expect(days(3, [])).toEqual(['first-days', 'eating-out', 'first-days'])
    expect(days(1)).toEqual(['first-days'])
  })

  it('his topics in the order of the deck’s list, whichever has its set first', () => {
    const topic = (id: string) => ({ id }) as NonNullable<Deck['topics']>[number]
    const first = (topics: string[]) => nextSet({ ...deck, topics: topics.map(topic) }, ['love', 'school'], met([]), [], 0, [])?.id
    expect(first(['love', 'school'])).toBe('date')
    expect(first(['school', 'love'])).toBe('class')
  })

  it('the same one all day, whatever else he goes through meanwhile; once he has been through it, another', () => {
    const at = (used: string[]) => nextSet(deck, ['love', 'school'], met([]), used, 2, [offeredOn(1, p('first-days')), offeredOn(2, p('class'))])?.id
    expect(at([])).toBe('class')
    expect(at([warmedUp(p('date'))])).toBe('class')
    expect(at([warmedUp(p('class'))])).toBe('parents')
  })

  it('never one he has been through, nor the same two days running while there’s another', () => {
    expect(days(5, ['school'], { 0: ['class'] })).toEqual(['class', 'eating-out', 'first-days', 'eating-out', 'first-days'])
    // By the count alone it would be this one's turn again.
    expect(nextSet(deck, [], met([]), [], 1, [offeredOn(0, p('eating-out'))])?.id).toBe('first-days')
    expect(days(3, [], { 0: ['first-days'] })).toEqual(['first-days', 'eating-out', 'eating-out'])
  })

  it('none once he has met all of it', () => {
    expect(nextSet(deck, ['love'], met(['a', 'b', 'c']), [], 3, [])).toBeUndefined()
  })
})

describe('a set’s sounds', () => {
  it('its page saves the slow ones too, but leaves the single words to the warm-up', () => {
    const his = phrase('his', { dir: 'S', audio: 'his.mp3', audioSlow: 'his-slow.mp3', sayAudio: undefined, sayAudioSlow: undefined, reply: undefined, note: undefined, chunks: undefined, words: [{ km: 'w1', r: 'a', g: 'a' }, { km: 'w2', r: 'b', g: 'b' }] })
    const pack = set([his])
    const deck = { ...fixture, notes: [his], packs: [pack], lexicon: { w1: { r: 'a', g: 'a', audio: 'w1.mp3' }, w2: { r: 'b', g: 'b', audio: 'w2.mp3' } } } as unknown as Deck
    expect(setSounds(deck, pack)).toEqual(['his.mp3', 'his-slow.mp3'])
    expect(soundsOf(deck, [{ note: his, kind: 'say' }])).toEqual(['his.mp3', 'his-slow.mp3', 'w1.mp3', 'w2.mp3'])
  })

  it('his own voice for every row, theirs too for what the warm-up says to him, and a conversation’s lines', () => {
    const asked = phrase('asked', { dir: 'LS', audio: 'asked-f.mp3', sayAudio: 'asked-m.mp3', reply, practice: { reply: 3 } })
    const his = phrase('his', { dir: 'LS', audio: 'his-f.mp3', sayAudio: 'his-m.mp3' })
    const talk = conversation('dlg-role')
    const pack = set([asked, his, talk])
    expect(packSounds({ ...fixture, notes: [asked, his, talk], packs: [pack] }, pack)).toEqual(['asked-m.mp3', 'asked-f.mp3', 'his-m.mp3', ...talk.lines.map((l) => l.audio)])
  })
})

describe('Your part', () => {
  const notes = ['dlg-a', 'dlg-b', 'dlg-c', 'dlg-d'].map((id) => conversation(id))

  it('the list: what he hasn’t played first, in its order, then the one longest ago', () => {
    expect(freshest(notes.filter(isDialogue), ['dlg-c', 'dlg-a']).map((n) => n.id)).toEqual(['dlg-b', 'dlg-d', 'dlg-c', 'dlg-a'])
  })
})

describe('the built sets', () => {
  const built = (file: string) => {
    try {
      return JSON.parse(readFileSync(new URL(`../../../content/${file}`, import.meta.url), 'utf8')) as Deck
    } catch {
      return null // not built here
    }
  }
  const deck = built('deck.json')
  const deckEn = built('deck-en.json')

  it.runIf(deck?.packs && deckEn?.packs)('a link to the number drill is in sets that exist, to a part of it their deck has', () => {
    for (const [id, part] of Object.entries(PACK_DRILL)) {
      const its = [deck!, deckEn!].find((d) => d.packs!.some((p) => p.id === id))
      expect(its && drillSets(its), id).toContain(part)
    }
  })

  it.runIf(deck?.packs)('Khmer to send has no spaces between words, so Copy takes it as it is', () => {
    const texts = deck!.packs!.filter((p) => p.send).flatMap((p) => p.notes.map((id) => deck!.notes.find((n) => n.id === id)!))
    expect(texts.length).toBeGreaterThan(0)
    // Between sentences there is one; a space after every word would be the deck's own spelling.
    expect(texts.filter((n) => n.words.length > 1 && n.km.split(' ').length >= n.words.length).map((n) => n.id)).toEqual([])
    expect(texts.filter(isDialogue)).toEqual([])
  })

  // Every set of both apps, for a newcomer, for somebody in the middle of it and for whoever has met all of it, three rounds each.
  it.runIf(deck?.packs && deckEn?.packs)('every round of every set keeps the rules', () => {
    for (const d of [deck!, deckEn!]) {
      for (const pack of d.packs!.filter((p) => !p.send)) {
        const inSet = pack.notes.map((id) => d.notes.find((n) => n.id === id)!)
        for (const m of [met([]), met(pack.notes.filter((_, i) => i % 3 === 0)), met(pack.notes.filter((_, i) => i % 4 !== 3)), met(pack.notes)]) {
          const asked: string[] = []
          const shown: string[] = []
          const askedYet = new Set<string>()
          for (const seed of [1, 2, 3]) {
            const at = `${pack.id}, round ${seed}`
            const round = dealWarmUp(d, pack, m, { asked, shown }, seeded(seed))
            const looks = round.filter((s) => s.as === 'look')
            const asks = round.filter((s) => s.as !== 'look' && !isDialogue(s.note))
            const isNew = new Set(looks.map((s) => s.note.id))
            expect(asks.length, at).toBeLessThanOrEqual(WARM_UP)
            expect(looks.length, at).toBeLessThanOrEqual(NEW_MAX)
            expect(new Set(asks.map((s) => s.note.id)).size, at).toBe(asks.length)
            // As each comes up for the first time.
            const places = [...new Set(round.map((s) => s.note))].map((n) => inSet.indexOf(n))
            // Where the round's only two new ones end it, they are shown before the one that comes before them.
            const lastTwo = asks.map((s) => inSet.indexOf(s.note)).sort((a, b) => a - b).slice(-2)
            const ends = looks.length === 2 && lastTwo.every((i) => isNew.has(inSet[i].id))
            const inTurn = ends ? asks.map((s) => inSet.indexOf(s.note)) : places
            expect(inTurn, at).toEqual([...inTurn].sort((a, b) => a - b))
            const last = asks.at(-1)
            for (const s of looks) {
              const from = round.indexOf(s)
              const to = round.findIndex((x) => x.as !== 'look' && x.note === s.note)
              // Sooner only as the last one.
              expect(to - from >= ASKED_AFTER || (to > from && round[to] === last), `${at}: ${s.note.id}`).toBe(true)
            }
            round.forEach((s, i) => {
              if (isDialogue(s.note)) return expect(i, at).toBe(round.length - 1)
              // The set alone says whose line it is.
              expect(s.kind === 'say' ? 'say' : 'listen', at).toBe(sideOf(pack, s.note))
              if (s.as === 'reply') expect(m.seen.has(s.note.id) && !s.note.reply!.rest, at).toBe(true)
              if (!s.keepsAnswer && s.note.reply) expect(round.slice(i + 1).map((x) => x.note.r), `${at}: ${s.note.id}`).not.toContain(s.note.reply.r)
            })
            // What this set hasn't asked comes before anything a second time.
            const second = asks.filter((s) => askedYet.has(s.note.id))
            if (second.length && asks.length === WARM_UP) {
              const left = inSet.filter((n) => !isDialogue(n) && !askedYet.has(n.id) && !asks.some((s) => s.note === n))
              expect(left.length === 0 || looks.length === NEW_MAX, at).toBe(true)
            }
            for (const s of asks) askedYet.add(s.note.id), asked.push(askedIn(pack, s.note))
            shown.push(...isNew)
          }
        }
      }
    }
  })
})
