// When a phrase comes back (lib/rest.ts, decisions/0027): two whole days of rest after a right answer, in every form.
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Rating, type Settings, type StudyEvent } from '@shared/api'
import type { Deck, Note } from '@shared/content'
import { compareEvents } from '@web/lib/events'
import { comesBack, comingDays, missedLast, REST_DAYS, WAIT_MOST_DAYS } from '@web/lib/rest'
import { buildQueue, computeStates, type StudyMode } from '@web/lib/scheduler'
import { deck as fixture } from './fixtures/deck'

const at = (day: number, h = 9, m = 0) => new Date(2027, 1, day, h, m).getTime()
let seq = 0
const review = (id: string, time: number, rating: Rating = 3): StudyEvent => ({ id: `r${String(++seq).padStart(6, '0')}`, cardId: id, kind: 'review', rating, at: time, deviceId: 'd1' })
const learn = (id: string, day: number, m = 0) => [review(id, at(day, 9, m)), review(id, at(day, 9, m + 10))]

/** Phrases to hear, say and answer; every second answer is the next phrase. */
const reply = (i: number, noteId?: string) => ({ km: `r${i}`, r: `answer ${i}`, en: '', audio: 'r.mp3', noteId })
const deck: Deck = {
  ...fixture,
  notes: Array.from({ length: 60 }, (_, i): Note => ({ ...fixture.notes[0], id: `p${i}`, pos: i, theme: `t${i}`, scene: 'x', reply: reply(i, i % 2 ? undefined : `p${i + 1}`), practice: { reply: i + 15.6, scene: i + 15.7 } })),
}
const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, newPerDay: 0, practicePerDay: 0, ...patch })
function look(events: StudyEvent[], now: number, s = settings(), mode: StudyMode = 'normal') {
  const sorted = events.filter((e) => e.at <= now).sort(compareEvents)
  const states = computeStates(deck, sorted, s, now)
  return { states, ids: buildQueue(deck, states, sorted, s, now, mode).cards.map((c) => c.card.id) }
}
const days = (events: StudyEvent[], id: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((d) => look(events, at(d)).ids.includes(id))

describe('a phrase somebody got right', () => {
  // Both sides begun on the 1st, and due again on the 3rd.
  const both = [...learn('p0:listen', 1), ...learn('p0:say', 1, 3)]

  it('rests for two whole days, then one of its cards comes, and the other after the next rest', () => {
    expect(look(both, at(3)).states.get('p0:say')!.due!).toBeLessThan(at(4, 4))
    expect(look(both, at(2)).ids).toEqual([])
    expect(look(both, at(3)).ids).toEqual([])
    const [first, ...more] = look(both, at(4)).ids
    expect(more).toEqual([])
    const other = first === 'p0:listen' ? 'p0:say' : 'p0:listen'
    const then = [...both, review(first, at(4))]
    expect(days(then, other, 4, 9)).toEqual([7, 8, 9])
  })

  it('comes back the next day as the card that was missed, and only as that one', () => {
    const missed = [...both, review('p0:say', at(4), 1), review('p0:say', at(4, 9, 10))]
    expect(look(missed, at(5)).ids).toEqual(['p0:say'])
  })

  it('also rests after a situation from an older version, or as the answer to another one', () => {
    const scene = [...both, review('p0:scene', at(6))]
    expect(days(scene, look(scene, at(9)).ids[0], 7, 9)).toEqual([9])
    const answer = [...learn('p1:say', 1), review('p0:reply', at(3))]
    expect(days(answer, 'p1:say', 3, 7)).toEqual([6, 7])
  })

  it('waits for a week at most, whatever else comes of it', () => {
    // Its other side every other day, as on a phone with an older version.
    const busy = [...both, ...[3, 5, 7, 9, 11].map((d) => review('p0:listen', at(d, 8)))]
    const due = look(busy, at(2)).states.get('p0:say')!.due!
    expect(days(busy, 'p0:say', 3, 12)[0]).toBe(new Date(due).getDate() + WAIT_MOST_DAYS)
    expect(comesBack(look(busy, at(2)).states.get('p0:say')!, [3, 5, 7, 9].map((d) => at(d, 8)), settings())).toBe(due + WAIT_MOST_DAYS * 86_400_000)
  })

  it('rests as long after weeks away: days off don’t use up the week', () => {
    // Both sides are due since the 3rd, and the first day back is the 25th.
    const [first] = look(both, at(25)).ids
    const other = first === 'p0:listen' ? 'p0:say' : 'p0:listen'
    expect(days([...both, review(first, at(25))], other, 25, 29)).toEqual([28, 29])
  })

  it('only hearing or only saying asks for the card of that kind', () => {
    expect(look(both, at(4), settings(), 'listen').ids).toEqual(['p0:listen'])
    expect(look(both, at(4), settings(), 'say').ids).toEqual(['p0:say'])
    expect(look(both, at(3), settings(), 'say').ids).toEqual([])
  })

  it('put away for today, nothing else of it takes its place', () => {
    const [first] = look(both, at(4)).ids
    expect(look([...both, { ...review(first, at(4)), kind: 'bury', rating: undefined }], at(4, 10)).ids).toEqual([])
  })
})

describe('the session', () => {
  const learned = Array.from({ length: 14 }, (_, i) => learn(`p${i}:listen`, 14 - i)).flat()
  const missed = [20, 21, 22].flatMap((i) => [...learn(`p${i}:listen`, 10), review(`p${i}:listen`, at(19), 1), review(`p${i}:listen`, at(19, 9, 10))])
  const numbers = (ids: string[]) => ids.map((id) => Number(id.slice(1, -7)))

  it('opens with the ten had longest ago, then has what was missed the last time, then the others', () => {
    const events = [...learned, ...missed]
    const { ids } = look(events, at(20))
    expect(numbers(ids)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 20, 21, 22, 3, 2, 1, 0])
    // It stays that way while they work through it.
    let log = events
    ids.forEach((id, i) => {
      expect(look(log, at(20, 10, i)).ids[0], `card ${i}`).toBe(id)
      log = [...log, review(id, at(20, 10, i))]
    })
  })

  it('doesn’t open with a step left over from a session that was broken off', () => {
    const { ids } = look([...learned, review('p30:listen', at(19, 21), 1)], at(20))
    expect(numbers(ids).indexOf(30)).toBe(10)
    // Missed again today, it comes back after its minutes, like any other.
    const again = [...learned, review('p30:listen', at(19, 21), 1), review('p30:listen', at(20), 1), review('p13:listen', at(20, 9, 3))]
    expect(look(again, at(20, 9, 5)).ids[0]).toBe('p30:listen')
  })

  it('on a catch-up day, too: yesterday’s don’t come first', () => {
    // 90 cards due; what was missed yesterday is the first to save, and still not the first to come.
    const many: Deck = { ...deck, notes: Array.from({ length: 120 }, (_, i) => ({ ...deck.notes[0], id: `q${i}`, pos: i, reply: undefined, practice: undefined })) }
    const events = [
      ...Array.from({ length: 90 }, (_, i) => learn(`q${i}:listen`, 1 + (i % 6))).flat(),
      ...Array.from({ length: 12 }, (_, i) => [review(`q${i}:listen`, at(19), 1), review(`q${i}:listen`, at(19, 9, 10))]).flat(),
    ].sort(compareEvents)
    const states = computeStates(many, events, settings(), at(20))
    const q = buildQueue(many, states, events, settings(), at(20))
    expect(q.catchUp).not.toBeNull()
    expect(q.cards.slice(0, 10).filter((c) => c.lastReview! >= at(19, 4))).toEqual([])
    expect(q.cards.slice(10, 22).every((c) => c.lastReview! >= at(19, 4))).toBe(true)
  })
})

describe('phrases known in several forms', () => {
  // Twenty phrases are had on the 21st, all right, each on its listening side. The saying side of all of them is due by then, and ten
  // have an answer card that comes due as well. Twenty more were last had on the 6th and 7th.
  /** Learned on the first of these days, and right on the others. */
  const right = (id: string, days: number[]) => days.flatMap((d, i) => (i ? [review(id, at(d))] : learn(id, d)))
  const events = [
    ...Array.from({ length: 10 }, (_, i) => [...right(`p${i * 2 + 1}:listen`, [1, 4, 21]), ...right(`p${i * 2 + 1}:say`, [2, 5]), review(`p${i * 2 + 1}:reply`, at(9)), review(`p${i * 2 + 1}:reply`, at(11))]).flat(),
    ...Array.from({ length: 10 }, (_, i) => [...right(`p${i * 2 + 20}:listen`, [1, 4, 21]), ...right(`p${i * 2 + 20}:say`, [2, 5])]).flat(),
    ...Array.from({ length: 10 }, (_, i) => right(`p${i * 2 + 40}:listen`, [3, 6])).flat(),
    ...Array.from({ length: 10 }, (_, i) => right(`p${i * 2 + 41}:listen`, [4, 7])).flat(),
  ]
  const lastTime = new Set(events.filter((e) => e.at >= at(21, 4)).map((e) => e.cardId.split(':')[0]))

  it('for two days none of what was right the last time comes, in any form, and it isn’t lost', () => {
    expect(lastTime.size).toBe(20)
    const of = (ids: string[]) => ids.map((id) => id.split(':')[0]).filter((p) => lastTime.has(p))
    for (const d of [22, 23]) {
      const { ids, states } = look(events, at(d))
      const waiting = [...states.values()].filter((s) => lastTime.has(s.card.noteId) && s.phase === 'review' && s.card.kind !== 'scene' && s.due! < at(d + 1, 4))
      expect(waiting.length, `day ${d}`).toBeGreaterThanOrEqual(20) // they are due
      expect(ids.length, `day ${d}`).toBeGreaterThan(10) // and there's enough else to do
      expect(of(ids), `day ${d}`).toEqual([])
    }
    // Then they have rested: each comes, once.
    expect(of(look(events, at(24)).ids).sort()).toEqual([...lastTime].sort())
  })
})

describe('every phone', () => {
  it('has the same day, in whatever order the answers arrived and from whichever phone', () => {
    let n = 3
    const random = () => (n = (n * 48271) % 2147483647) / 2147483647
    const events = Array.from({ length: 400 }, () => ({ ...review(`p${Math.floor(random() * 40)}:${['listen', 'say', 'reply', 'scene'][Math.floor(random() * 4)]}`, at(1 + Math.floor(random() * 18), 9, Math.floor(random() * 600)), random() < 0.8 ? 3 : 1), deviceId: random() < 0.5 ? 'd1' : 'd2' }))
    const shuffled = events.map((e) => [random(), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e)
    expect(look(shuffled, at(20)).ids).toEqual(look(events, at(20)).ids)
  })

  it('goes on after its clock was ahead: an answer dated next year keeps only its own card away', () => {
    const both = [...learn('p0:listen', 1), ...learn('p0:say', 1, 3)]
    expect(look(both, at(10)).ids).toHaveLength(1)
    const events = [...both, review('p0:listen', at(400))].sort(compareEvents)
    const states = computeStates(deck, events, settings(), at(10))
    expect(buildQueue(deck, states, events, settings(), at(10)).cards.map((c) => c.card.id)).toEqual(['p0:say'])
  })
})

it('a phrase somebody lines up comes that day, although another card had it as its answer', () => {
  const s = settings({ newPerDay: 1 })
  // p1 is the answer to p0, and p0 was answered today.
  const today = [...learn('p0:listen', 1), review('p0:reply', at(20, 8))]
  const wish: StudyEvent = { ...review('p1:listen', at(20, 8, 30)), kind: 'prioritize', rating: undefined }
  expect(look([...today, wish], at(20), s).ids).toContain('p1:listen')
  expect(look(today, at(20), s).ids).not.toContain('p1:listen')
})

describe('the days a phrase’s page names', () => {
  const both = [...learn('p0:listen', 1), ...learn('p0:say', 1, 3)]
  /** What the page says on a day, and the days on which each card then first comes if all goes right. */
  const compare = (events: StudyEvent[], day: number) => {
    const { states } = look(events, at(day, 22))
    const cards = (['listen', 'say', 'reply'] as const).map((k) => states.get(`p0:${k}`)!).filter((c) => c.phase === 'review')
    const had = cards.flatMap((c) => c.history.map((h) => h.at))
    const says = new Map([...comingDays(cards, had, settings(), at(day, 22))].map(([c, t]) => [c.card.id, new Date(t).getDate()]))
    const comes = new Map<string, number>()
    let all = events
    for (let d = day; d <= 28; d++)
      for (const id of look(all, at(d, 23)).ids) {
        if (!comes.has(id)) comes.set(id, d)
        all = [...all, review(id, at(d, 23))]
      }
    return { says, comes }
  }

  it('are never the same for two of its cards, and the cards come on them', () => {
    const { says, comes } = compare(both, 1)
    expect([...says.values()].sort()).toEqual([4, 7])
    expect(says).toEqual(comes)
  })

  it('also hold when both are long due, after a miss, and with an answer card', () => {
    for (const [events, day] of [[both, 20], [[...both, review('p0:say', at(4), 1), review('p0:say', at(4, 9, 10))], 4], [[...both, ...learn('p0:reply', 4)], 4]] as const) {
      const { says, comes } = compare([...events], day)
      for (const [id, d] of says) if (d <= 28) expect(comes.get(id), id).toBe(d)
      expect(new Set(says.values()).size).toBe(says.size)
    }
  })
})

it('an answer that belongs to many phrases still comes up itself', () => {
  const same: Deck = { ...deck, notes: deck.notes.map((x, i) => (i && i < 30 ? { ...x, reply: reply(0, 'p0') } : x)) }
  const events = [...learn('p0:say', 1), ...Array.from({ length: 20 }, (_, i) => review(`p${i + 1}:reply`, at(i + 2)))].sort(compareEvents)
  const on = (d: number) => {
    const until = events.filter((e) => e.at < at(d, 8))
    const states = computeStates(same, until, settings(), at(d, 8))
    return { due: states.get('p0:say')!.due!, ids: buildQueue(same, states, until, settings(), at(d, 8)).cards.map((c) => c.card.id) }
  }
  const first = Array.from({ length: 20 }, (_, i) => i + 2).find((d) => on(d).ids.includes('p0:say'))!
  expect(first).toBe(new Date(on(2).due).getDate() + WAIT_MOST_DAYS)
})

it('over two months of study: never two cards of a phrase on a day, none within two days of a right answer but what was missed, and the day stays as it began', () => {
  let n = 7
  const random = () => (n = (n * 48271) % 2147483647) / 2147483647
  const s = settings({ newPerDay: 4, practicePerDay: 2 })
  let events: StudyEvent[] = []
  /** When each phrase was last had, and whether all went right. */
  const had = new Map<string, { day: number; right: boolean }>()
  const notes = (id: string) => [id.split(':')[0], ...(id.endsWith(':reply') ? [deck.notes.find((x) => x.id === id.split(':')[0])!.reply!.noteId ?? []].flat() : [])]
  let early = 0
  for (let d = 1; d <= 60; d++) {
    if (random() < 0.15) continue
    const morning = look(events, at(d), s)
    const reviews = morning.ids.filter((id) => morning.states.get(id)!.phase === 'review')
    const seen = morning.ids.flatMap(notes)
    expect(new Set(seen).size, `day ${d}`).toBe(seen.length)
    for (const id of reviews) {
      const c = morning.states.get(id)!
      const waited = at(d + 1, 4) - c.due! > WAIT_MOST_DAYS * 86_400_000 || missedLast(c.history, s)
      for (const x of notes(id)) if (!waited && had.get(x)?.right && d - had.get(x)!.day <= REST_DAYS) early++
    }
    const today = new Map<string, boolean>()
    // In any order: what's left is what the morning said.
    const left = new Set(morning.ids)
    for (let i = 0; left.size; i++) {
      const id = [...left][Math.floor(random() * left.size)]
      const ok = random() < 0.85
      events = [...events, review(id, at(d, 10, i), ok ? 3 : 1), ...(ok && morning.states.get(id)!.phase === 'review' ? [] : [review(id, at(d, 20, i)), review(id, at(d, 21, i))])]
      for (const x of notes(id)) today.set(x, (today.get(x) ?? true) && ok)
      left.delete(id)
      if (i % 5 === 0) expect(look(events, at(d, 22), s).ids.sort(), `day ${d}, after ${i + 1}`).toEqual([...left].sort())
    }
    for (const [x, right] of today) had.set(x, { day: d, right })
  }
  expect(early).toBe(0)
  expect(events.length).toBeGreaterThan(400)
})

it('a phrase it isn’t time to say yet doesn’t hold up one that only rests', () => {
  // Ten phrases heard, two of them said, all but p0 last had days ago and not due. Nine others were heard since p0: it's
  // time to say it, and for no other one, also once today's two new ones are heard.
  const s = settings({ newPerDay: 2 })
  const events = [
    ...Array.from({ length: 10 }, (_, i) => [...learn(`p${i}:listen`, 1 + Math.floor(i / 2), i), review(`p${i}:listen`, at(8))]).flat(),
    ...[1, 2].flatMap((i) => [...learn(`p${i}:say`, 6), review(`p${i}:say`, at(8))]),
    review('p0:listen', at(10)),
  ].sort(compareEvents)
  const near: Deck = { ...deck, sayDelay: 9, notes: deck.notes.map((x) => ({ ...x, practice: undefined })) }
  const cards = buildQueue(near, computeStates(near, events, s, at(11)), events, s, at(11)).cards
  expect(cards.map((c) => c.card.id).sort()).toEqual(['p0:say', 'p10:listen'])
})

it('which phrases are new and which are said for the first time stays as the day began, whatever comes first, at three and five a day', () => {
  let n = 11
  const random = () => (n = (n * 48271) % 2147483647) / 2147483647
  const near: Deck = { ...deck, sayDelay: 15, notes: Array.from({ length: 200 }, (_, i) => ({ ...deck.notes[0], id: `q${i}`, pos: i, reply: undefined, practice: undefined })) }
  for (const newPerDay of [3, 5]) {
    const s = settings({ newPerDay })
    let events: StudyEvent[] = []
    const fresh = (now: number) => {
      const states = computeStates(near, events, s, now)
      const { cards } = buildQueue(near, states, events, s, now)
      return { cards, fresh: cards.flatMap((c) => (c.phase === 'new' ? c.card.id : [])).sort() }
    }
    let says = 0
    for (let d = 1; d <= 30; d++) {
      const { cards, fresh: morning } = fresh(at(d))
      let left = morning
      const order = cards.map((c) => c.card.id).sort(() => random() - 0.5)
      order.forEach((id, i) => {
        events = [...events, ...learn(id, d, 0).map((e, k) => ({ ...e, at: at(d, 10, 2 * i + k), ...(k === 0 && random() < 0.15 && { rating: 1 as const }) }))]
        left = left.filter((x) => x !== id)
        expect(fresh(at(d, 10, 2 * i + 1)).fresh, `${newPerDay} a day, day ${d}, after ${i + 1}`).toEqual(left)
      })
      says += morning.filter((id) => id.endsWith(':say')).length
    }
    expect(says).toBeGreaterThan(20)
  }
})
