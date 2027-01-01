// What daily study asks (isDaily): listen, say, and answers that don't rest. Whoever has begun other cards (scenes, his part in a
// conversation, an answer that rests now) loses nothing, and none of them is ever waiting again.
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings, type StudyEvent } from '@shared/api'
import { deckCards, isDaily, type Deck, type Note, type Reply } from '@shared/content'
import { activityOf, streakOf } from '@web/lib/day'
import { openerFor } from '@web/lib/openers'
import { metFrom } from '@web/lib/play/met'
import { conversations } from '@web/lib/play/part'
import { buildReports } from '@web/lib/report'
import { buildQueue, computeStates, computeStats, todaySummary, tomorrowsQueue, type StudyMode } from '@web/lib/scheduler'
import { deck as base, dialogue } from './fixtures/deck'

const at = (d: number, h = 9, m = 0) => new Date(2027, 0, d, h, m).getTime()
let n = 0
const review = (cardId: string, time: number, rating: 1 | 3 = 3, deviceId = 'a'): StudyEvent => ({ id: `daily-${String(++n).padStart(4, '0')}`, cardId, kind: 'review', rating, at: time, durationMs: 9000, deviceId })
const learned = (id: string, day = 1) => [review(id, at(day)), review(id, at(day, 9, 11)), review(id, at(day + 2))]
const inOrder = (events: StudyEvent[]) => [...events].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
const answer = (r: string, more: Partial<Reply> = {}): Reply => ({ km: r, r, en: r, audio: 'r.mp3', ...more })

/** 80 phrases he says, each with a scene, every fourth with an answer that rests; and a conversation with a part for him. */
const phrases = Array.from({ length: 80 }, (_, i): Note => ({
  ...base.notes[0],
  id: `p${i}`, pos: i, dir: 'S', theme: `t${i % 20}`, km: `ក${i}`, scene: `Moment ${i}.`,
  reply: i % 4 ? undefined : answer(`answer ${i}`, { rest: true }),
  practice: { scene: i + 0.2, ...(i % 4 === 0 && { reply: i + 0.1 }) },
})) // prettier-ignore
const talk: Note = { ...dialogue, id: 'dlg-x', pos: 80, lines: dialogue.lines!.map((l, i) => ({ ...l, you: i % 2 === 1 })), practice: { turn: 80.3 } }
/** Nobody has met these yet. */
const fresh = Array.from({ length: 30 }, (_, i): Note => ({ ...base.notes[1], id: `new${i}`, pos: 90 + i }))
const deck: Deck = { ...base, notes: [...phrases, talk, ...fresh] }
const without: Deck = { ...deck, notes: deck.notes.map((x) => ({ ...x, practice: undefined })) }
const gone = deckCards(deck).filter((c) => !isDaily(deck.notes.find((x) => x.id === c.noteId), c.kind))
/** All learned, then every one of the cards that left answered on the 5th: more than 100 of them, all overdue on the 20th. */
const log = inOrder([...[...phrases, talk].flatMap((x) => learned(x.lines ? `${x.id}:listen` : `${x.id}:say`)), ...gone.map((c, i) => review(c.id, at(5, 9, i % 50)))])
const settings = (s: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, newPerDay: 0, practicePerDay: 5, minutesPerDay: 0, ...s })
const queue = (d: Deck, events: StudyEvent[], now: number, s = settings(), mode: StudyMode = 'normal') => buildQueue(d, computeStates(d, events, s, now), events, s, now, mode)
const summary = (d: Deck, events: StudyEvent[], now: number, s = settings()) => todaySummary(d, computeStates(d, events, s, now), { events } as never, s, now)
const ids = (cards: { card: { id: string } }[]) => cards.map((c) => c.card.id)

describe('cards that left daily study', () => {
  it('are scenes, his part in a conversation, and answers that rest', () => {
    expect(gone).toHaveLength(80 + 20 + 1)
    const asked: Note = { ...phrases[0], reply: answer('x') }
    expect((['listen', 'say', 'reply', 'scene', 'turn'] as const).filter((k) => isDaily(asked, k))).toEqual(['listen', 'say', 'reply'])
    expect(isDaily(phrases[0], 'reply')).toBe(false)
  })

  it.each(['normal', 'extra', 'listen', 'say'] as const)('never come, begun or not, lined up or not (%s)', (mode) => {
    const lined = inOrder([...log.filter((e) => e.at < at(5)), ...['p1:scene', 'p4:reply', 'dlg-x:turn'].map((cardId): StudyEvent => ({ ...review(cardId, at(5)), kind: 'prioritize', rating: undefined }))])
    for (const events of [log, lined]) for (const d of [6, 8, 20, 60]) expect(ids(queue(deck, events, at(d), settings(), mode).cards).filter((id) => /:(reply|scene|turn)$/.test(id)), `day ${d}`).toEqual([])
  })

  it('overdue for weeks, they change nothing: cards, minutes, new phrases, catch-up day and tomorrow are those of a deck without them', () => {
    for (const s of [settings({ newPerDay: 7 }), settings({ minutesPerDay: 10 })])
      for (const d of [6, 12, 20, 60]) {
        const [a, b] = [deck, without].map((x) => ({ queue: queue(x, log, at(d), s), today: summary(x, log, at(d), s), tomorrow: tomorrowsQueue(x, log, s, at(d)).queue }))
        expect([ids(a.queue.cards), a.queue.counts, a.queue.catchUp], `day ${d}`).toEqual([ids(b.queue.cards), b.queue.counts, b.queue.catchUp])
        expect(a.today, `day ${d}`).toEqual(b.today)
        expect([ids(a.tomorrow.cards), a.tomorrow.counts], `day ${d}`).toEqual([ids(b.tomorrow.cards), b.tomorrow.counts])
      }
  })

  it('their days, minutes and number stay', () => {
    const s = settings()
    const days = activityOf(log, s, 'km')
    expect(days.size).toBe(3)
    expect(streakOf(days, s, at(5, 20)).current).toBe(2) // with the free day between
    const stats = computeStats(deck, computeStates(deck, log, s, at(6)), { events: log } as never, s, at(6))
    expect(stats.situations).toBe(gone.length)
    expect(stats.daysPracticed).toBe(3)
    expect(stats.totalMinutes).toBe([...days.values()].reduce((sum, d) => sum + Math.round((d.ms + d.met * 12_000) / 60_000), 0))
  })

  it('one answered this morning on a phone that still has an older version keeps the answer card of its phrase away today', () => {
    const asks: Deck = { ...deck, notes: deck.notes.map((x) => (x.id === 'p0' ? { ...x, dir: 'LS', reply: answer('x'), practice: { reply: 0.1, scene: 0.2 } } : x)) }
    const begun = inOrder([...learned('p0:listen'), ...log.filter((e) => e.cardId !== 'p0:reply')])
    const replies = (events: StudyEvent[]) => ids(queue(asks, events, at(9, 12)).cards).filter((id) => id.endsWith(':reply'))
    expect(replies(begun)).toEqual(['p0:reply'])
    expect(replies([...begun, review('p0:scene', at(9, 8), 3, 'other')])).toEqual([])
  })

  it.each([['a number of cards', settings({ newPerDay: 7 })], ['minutes', settings({ minutesPerDay: 5 })]])('answered today on an older version, they were work: a catch-up day done there is done here (%s)', (_, s) => {
    // Small days, then the 30th: far more waits than on a usual day, so it asks for a part of it.
    const small = inOrder([...log, ...Array.from({ length: 9 }, (_, d) => phrases.slice(0, 10).map((x, i) => review(`${x.id}:say`, at(6 + d, 9, i)))).flat()])
    const { goal } = queue(deck, small, at(30), s).catchUp!
    expect(goal).toBeGreaterThan(20)
    // The older version took its cards from the ones that left.
    const left = (answered: number) => queue(deck, inOrder([...small, ...gone.slice(0, answered).map((c, i) => review(c.id, at(30, 8, i), 3, 'other'))]), at(30), s)
    expect([0, 15, goal!].map((n) => left(n).counts.review)).toEqual([goal, goal! - 15, 0])
    expect(left(goal!).catchUp?.goal).toBe(goal)
  })

  it('reviewed today on an older version, they count toward the daily maximum', () => {
    const s = settings({ maxReviewsPerDay: 20 })
    const done = gone.slice(0, 15).map((c, i) => review(c.id, at(20, 8, i), 3, 'other'))
    expect(queue(deck, log, at(20), s).counts.review).toBe(20)
    expect(queue(deck, inOrder([...log, ...done]), at(20), s).counts.review).toBe(5)
  })

  it('started today on an older version, they take their places among the day’s new answer cards', () => {
    const asks: Deck = { ...deck, notes: deck.notes.map((x, i) => (x.lines || i < 40 || i >= 80 ? x : { ...x, dir: 'LS', reply: answer(`own ${i}`), practice: { reply: i + 0.1, scene: i + 0.2 } })) }
    const begun = inOrder([...log.filter((e) => e.at < at(5)), ...phrases.slice(40).flatMap((x) => learned(`${x.id}:listen`)), review('gone:listen', at(4))])
    const fresh = (...started: string[]) => queue(asks, inOrder([...begun, ...started.map((id, i) => review(id, at(9, 8, i), 3, 'other'))]), at(9, 12)).counts.practice
    expect(fresh()).toBe(5)
    expect(fresh('p1:scene', 'p4:reply')).toBe(3)
    expect(fresh('p1:scene', 'p2:scene', 'p3:scene', 'p4:reply', 'dlg-x:turn')).toBe(0)
  })

  it('a conversation he hid on his turn stays hidden in Your part', () => {
    const s = settings()
    const hid: StudyEvent[] = [...log, { id: 'daily-hide', cardId: 'dlg-x:turn', kind: 'suspend', at: at(6), deviceId: 'a' }]
    const list = (events: StudyEvent[]) => conversations(deck, metFrom({ deck, settings: s, states: computeStates(deck, events, s, at(7)) })).length
    expect([list(log), list(hid)]).toEqual([1, 0])
  })

  it('an overdue one doesn’t keep a phrase off Today’s greeting; a card that’s asked does', () => {
    const s = settings()
    const hi = (reply: Reply): Deck => ({ ...deck, notes: [{ ...phrases[0], id: 'how-are-you', reply }] })
    const opener = (d: Deck, events: StudyEvent[]) => openerFor(d, computeStates(d, events, s, at(9)), s, at(9), new Set())?.id
    const met = learned('how-are-you:say')
    const [rests, asked] = [hi(answer('x', { rest: true })), hi(answer('x'))]
    for (const kind of ['scene', 'reply']) expect(opener(rests, [...met, review(`how-are-you:${kind}`, at(5))]), kind).toBe('how-are-you')
    expect(opener(asked, [...met, review('how-are-you:reply', at(5))])).toBeUndefined()
  })

  it('their ids stay cards of the deck: the server takes reports about them from phones with an older version', () => {
    expect(deckCards(deck).map((c) => c.id)).toEqual(expect.arrayContaining(['p0:scene', 'p0:reply', 'dlg-x:turn']))
    const [report] = buildReports(log.filter((e) => e.at > at(5, 0)), { deviceId: 'a', settings: settings(), now: at(6), reportedThrough: null, course: 'km', level: 0, app: 'x', standalone: false, account: false })
    expect(report.practice?.answers).toBe(gone.length)
  })
})

describe('no answer comes back too soon', () => {
  /** Phrases he only hears, all learned on the same days, each with an answer card; every theme has one. */
  const asking = (answers: (string | Reply)[]): Deck => ({
    ...base,
    notes: answers.map((r, i) => ({ ...base.notes[2], id: `q${i}`, pos: i, theme: `t${i}`, km: `ស${i}`, reply: typeof r === 'string' ? answer(r) : r, practice: { reply: i + 0.5 } })),
  })
  const s = settings({ practicePerDay: 2 })
  /** Everything of a deck learned on the 1st and 3rd, and a third day of study: answer cards wait for that. */
  const begin = (d: Deck) => [...d.notes.flatMap((x) => learned(`${x.id}:listen`)), review('gone:listen', at(4))]
  /** Studies every day up to `last`, and gives the new answer cards of each day. */
  const study = (d: Deck, last: number) => {
    let events = inOrder(begin(d))
    const days: { day: number; answers: string[] }[] = []
    for (let day = 5; day <= last; day++) {
      const { cards } = queue(d, events, at(day), s)
      days.push({ day, answers: cards.filter((c) => c.card.kind === 'reply' && c.phase === 'new').map((c) => d.notes.find((x) => x.id === c.card.noteId)!.reply!.r) })
      // Good answers only: reviews move away and leave the days to the new ones.
      events = [...events, ...cards.map((c, i) => review(c.card.id, at(day, 9, i)))]
    }
    return days
  }

  it('not among the next ten new ones, and no two of a day begin alike', () => {
    const d = asking(Array.from({ length: 60 }, (_, i) => (i % 3 === 0 ? 'OK, sure' : i % 3 === 1 ? `Sure, number ${i}` : `Answer ${i}`)))
    const days = study(d, 40)
    const all = days.flatMap((x) => x.answers)
    expect(all.length).toBeGreaterThan(30)
    expect(all.filter((r) => r === 'OK, sure').length).toBeGreaterThan(2)
    all.forEach((r, i) => expect(all.slice(Math.max(0, i - 10), i), `new card ${i}`).not.toContain(r))
    for (const x of days) expect(new Set(x.answers.map((r) => r.split(/[ ,]/)[0].replace('Answer', r))).size, `day ${x.day}`).toBe(x.answers.length)
  })

  it('where all that’s ready has the same answer, one comes, and the next after 21 days', () => {
    const days = study(asking(Array.from({ length: 6 }, () => 'OK, sure')), 50)
    expect(days.filter((x) => x.answers.length).map((x) => [x.day, x.answers.length])).toEqual([[6, 1], [28, 1], [50, 1]])
  })

  it('the day’s cards stay the same whatever he answers first', () => {
    const d = asking(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'a', 'k', 'l', 'm'])
    const four = settings({ practicePerDay: 4 })
    // Ten behind him, "a" the first of them: with one more it would be out of the last ten.
    const events = inOrder([...begin(d), ...Array.from({ length: 10 }, (_, i) => review(`q${i}:reply`, at(5, 9, i)))])
    const fresh = (log: StudyEvent[]) => ids(queue(d, log, at(6, 12), four).cards.filter((c) => c.phase === 'new'))
    const morning = fresh(events)
    expect([...morning].sort()).toEqual(['q11:reply', 'q12:reply', 'q13:reply'])
    for (const first of morning) expect([first, ...fresh([...events, review(first, at(6, 11))])].sort()).toEqual([...morning].sort())
  })

  it('an answer card that is begun comes back when it’s due, whatever came in between', () => {
    const d = asking(['same', 'same'])
    const events = inOrder([...begin(d), review('q0:reply', at(5)), review('q1:reply', at(5, 10))])
    expect(ids(queue(d, events, at(12)).cards)).toEqual(expect.arrayContaining(['q0:reply', 'q1:reply']))
  })

  it('the hand-picked ones come first', () => {
    const d = asking(['a', 'b', answer('c', { rank: 2 }), answer('d', { rank: 1 })])
    expect(study(d, 6)[1].answers).toEqual(['d', 'c'])
  })
})
