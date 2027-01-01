// Practice cards (decisions/0009) on existing notes: the one kind daily study asks is the answer card. What left it: daily.test.ts.
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Rating, type Settings, type StudyEvent } from '@shared/api'
import { cardId, deckCards, parseCardId, practicePrereqs, type Deck, type Note } from '@shared/content'
import { compareEvents } from '@web/lib/events'
import { countKnown, knowledgeMap } from '@web/lib/knowledge'
import { skipCount } from '@web/lib/level'
import { buildReports } from '@web/lib/report'
import {
  buildQueue,
  computeStates,
  computeStats,
  tomorrowsQueue,
  type CardState,
  type StudyMode,
} from '@web/lib/scheduler'
import { answerOf, pickPractice, type PracticeCandidate, type PracticePlan } from '@web/lib/practice'
import { otherAnswers, otherWays } from '@web/lib/otherWays'
import { deck as base, dialogue } from './fixtures/deck'

const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m).getTime()
const MIN = 60_000

let seq = 0
const review = (id: string, time: number, rating: Rating = 3): StudyEvent => ({
  id: `p${String(++seq).padStart(4, '0')}`,
  cardId: id,
  kind: 'review',
  rating,
  at: time,
  deviceId: 'd1',
})
/**
 * Learned: Good, Good 10 minutes later (the phrase cards' learning steps), then Good again
 * when due two days later, so the next review is about two weeks out and days 4-12 are quiet.
 */
const graduate = (id: string, t: number) => [review(id, t), review(id, t + 10 * MIN), review(id, t + 2 * 86_400_000)]

const turnDialogue = (id: string, pos: number): Note => ({ ...dialogue, id, pos, practice: { turn: pos + 0.3 } })

/**
 * The fixture deck with practice cards: massage-good (L) has a reply card whose reply is the phrase so-comfy; hello,
 * want-water and softer have one with an answer that is no phrase of its own; three dialogues have turn cards, which never come.
 */
const reply = (r: string) => ({ km: r, r, en: r, audio: 'r.mp3' })
const deck: Deck = {
  ...base,
  themes: [...base.themes, { id: 'talk', label: 'Conversations', emoji: '💬' }],
  notes: [
    ...base.notes.map((n): Note => {
      if (n.id === 'massage-good') return { ...n, reply: { ...n.reply!, noteId: 'so-comfy', audioSlow: 'r-slow.mp3' }, practice: { reply: 5.6 } }
      if (n.id === 'hello') return { ...n, reply: reply('knyom sok sabay'), practice: { reply: 3.6 } }
      if (n.id === 'want-water') return { ...n, scene: 'The noodle lady brings your bowl. You’re thirsty.', reply: reply('mien tuk'), practice: { reply: 7.7, scene: 7.8 } }
      if (n.id === 'softer') return { ...n, reply: reply('baat, tov haey'), practice: { reply: 8.7 } }
      return n
    }),
    turnDialogue('dlg-a', 10),
    turnDialogue('dlg-b', 11),
    turnDialogue('dlg-c', 12),
  ],
}

const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, newPerDay: 50, ...patch })

function run(events: StudyEvent[], now: number, s = settings(), mode: StudyMode = 'normal', d = deck) {
  const sorted = [...events].sort(compareEvents)
  const states = computeStates(d, sorted, s, now)
  return { states, queue: buildQueue(d, states, sorted, s, now, mode, { sessionStart: now }) }
}
const practiceIn = (cards: CardState[]) => cards.filter((c) => ['reply', 'scene', 'turn'].includes(c.card.kind)).map((c) => c.card.id)

/** Everything a practice card here builds on, learned on day 1 (introduced then; last answered on day 3). */
const learnedDay1 = [
  ...graduate('hello:listen', at(1, 8, 58)),
  ...graduate('hello:say', at(1, 8, 59)),
  ...graduate('massage-good:listen', at(1, 9)),
  ...graduate('so-comfy:listen', at(1, 9, 1)),
  ...graduate('so-comfy:say', at(1, 9, 2)),
  ...graduate('want-water:listen', at(1, 9, 3)),
  ...graduate('want-water:say', at(1, 9, 4)),
  ...graduate('softer:listen', at(1, 9, 5)),
  ...graduate('softer:say', at(1, 9, 6)),
  ...['dlg-a', 'dlg-b', 'dlg-c'].flatMap((id, i) => graduate(`${id}:listen`, at(1, 10, i))),
  review('thanks:listen', at(2, 9)), // a third day of study: practice waits for that
]

describe('practice cards in the deck', () => {
  it('come from note.practice with their exported order; listen and say are unchanged', () => {
    const cards = deckCards(deck)
    expect(cards.filter((c) => c.kind === 'reply').map((c) => [c.id, c.order])).toEqual([['hello:reply', 3.6], ['massage-good:reply', 5.6], ['want-water:reply', 7.7], ['softer:reply', 8.7]])
    expect(cards.filter((c) => c.kind === 'scene').map((c) => c.id)).toEqual(['want-water:scene'])
    expect(cards.filter((c) => c.kind === 'turn').map((c) => c.id)).toEqual(['dlg-a:turn', 'dlg-b:turn', 'dlg-c:turn'])
    expect(deckCards(base).length).toBe(cards.filter((c) => c.kind === 'listen' || c.kind === 'say').length - 3)
  })

  it('build on the right cards: a reply on the note heard and the reply’s own phrase; a scene on the say card', () => {
    const get = (id: string) => deck.notes.find((n) => n.id === id)
    expect(practicePrereqs(get('massage-good')!, 'reply', get)).toEqual(['massage-good:listen', 'so-comfy:say'])
    expect(practicePrereqs(get('want-water')!, 'scene', get)).toEqual(['want-water:say'])
    const linked: Note = { ...dialogue, lines: dialogue.lines!.map((l) => (l.who === 'you' ? { ...l, you: true, noteId: 'water' } : l)) }
    expect(practicePrereqs(linked, 'turn', get)).toEqual(['dlg-water:listen', 'water:say'])
  })
})

describe('practice queue', () => {
  it('waits until what it builds on has settled for 3 study days', () => {
    const firstTwo = learnedDay1.filter((e) => e.at < at(2, 0))
    expect(practiceIn(run(firstTwo, at(2, 9)).queue.cards)).toEqual([])
    expect(practiceIn(run(firstTwo, at(3, 9)).queue.cards)).toEqual([])
    // And until the phrase, had on day 3, has rested (rest.ts).
    expect(practiceIn(run(learnedDay1, at(5, 9)).queue.cards)).toEqual([])
    const day6 = run(learnedDay1, at(6, 9))
    expect(practiceIn(day6.queue.cards)).toEqual(expect.arrayContaining(['massage-good:reply', 'want-water:reply']))
  })

  it('has its own daily limit, separate from new phrases', () => {
    const s = settings({ practicePerDay: 2, newPerDay: 3 })
    const { queue } = run(learnedDay1, at(9, 9), s)
    expect(queue.counts.practice).toBe(2)
    expect(queue.counts.new).toBe(3)
    // Two answered today leave none for the rest of the day; new phrases are untouched.
    const answered = practiceIn(queue.cards).map((id) => review(id, at(9, 9, 30)))
    const later = run([...learnedDay1, ...answered], at(9, 12), s)
    expect(later.queue.counts.practice).toBe(0)
  })

  it('brings none of a topic he didn’t pick, not even for a phrase he knows, unless he lined it up', () => {
    const topical: Deck = { ...deck, notes: deck.notes.map((n) => (['softer', 'massage-good', 'dlg-a'].includes(n.id) ? { ...n, topic: 'massage' } : n)) }
    const fresh = (topics?: string[], events = learnedDay1) => practiceIn(run(events, at(9, 9), settings({ practicePerDay: 10, topics }), 'normal', topical).queue.cards)
    const isMassage = (id: string) => /^(softer|massage-good|dlg-a):/.test(id)
    expect(fresh(['school']).filter(isMassage)).toEqual([])
    expect(fresh(['school'])).toContain('want-water:reply')
    expect(fresh([]).filter(isMassage)).toEqual([])
    expect(fresh(['massage']).filter(isMassage).length).toBeGreaterThan(0)
    // Never asked: as it always was.
    expect(fresh(undefined).filter(isMassage).length).toBeGreaterThan(0)
    const lined: StudyEvent = { ...review('softer:reply', at(8, 9)), kind: 'prioritize', rating: undefined }
    expect(fresh([], [...learnedDay1, lined])).toContain('softer:reply')
    // One he has already started keeps coming back.
    const started = [...learnedDay1, review('softer:reply', at(5, 9))]
    const none = settings({ topics: [] })
    const due = new Date(run(started, at(20, 9), none, 'normal', topical).states.get('softer:reply')!.due!).getDate()
    expect(practiceIn(run(started, at(due + 1, 12), none, 'normal', topical).queue.cards)).toContain('softer:reply')
  })

  it('is off at 0 and absent from extra mode', () => {
    expect(run(learnedDay1, at(9, 9), settings({ practicePerDay: 0 })).queue.counts.practice).toBe(0)
    expect(run(learnedDay1, at(9, 9), settings(), 'extra').queue.counts.practice).toBe(0)
  })

  it('never introduces one on a day its note or its reply’s phrase is studied', () => {
    // so-comfy:say lapses on day 8, so it's relearning and due: the reply card (whose answer it is) waits.
    const events = [...learnedDay1, review('so-comfy:say', at(8, 9), 1)]
    expect(practiceIn(run(events, at(8, 9, 5)).queue.cards)).not.toContain('massage-good:reply')
    // Answered today counts too.
    const today = [...learnedDay1, review('massage-good:listen', at(9, 8))]
    expect(practiceIn(run(today, at(9, 9)).queue.cards)).not.toContain('massage-good:reply')
  })

  it('waits until he has studied on three days, whatever his level says he knows', () => {
    const leveled = { ...deck, levels: [{ level: 1, pos: 9 }] }
    const s = settings({ levels: { km: 1 } })
    const day = (d: number) => review('thanks-much:listen', at(d, 9))
    const count = (events: StudyEvent[]) => run(events, at(9, 10), s, 'normal', leveled).queue.counts.practice
    expect(count([])).toBe(0)
    expect(count([day(5), day(7), day(9)])).toBe(0) // today is only the third
    expect(count([day(5), day(7), day(8)])).toBeGreaterThan(0)
  })

  it('waits while a prerequisite is relearning a lapse', () => {
    const events = [...learnedDay1, review('want-water:listen', at(6, 9), 1)]
    expect(practiceIn(run(learnedDay1, at(7, 9)).queue.cards)).toContain('want-water:reply')
    expect(practiceIn(run(events, at(7, 9)).queue.cards)).not.toContain('want-water:reply')
  })

  it('lets a phrase he knew all along rest until it has come back itself, unless he lines its card up', () => {
    // "I know this one", and the day after Got it on its Say side: both an Easy.
    const knew = [
      ...learnedDay1.filter((e) => !e.cardId.startsWith('want-water:')),
      review('want-water:listen', at(1, 9, 3), 4),
      review('want-water:say', at(2, 9, 3), 4),
    ]
    const all = settings({ practicePerDay: 10 })
    const on = (day: number, events = knew) => practiceIn(run(events, at(day, 9), all).queue.cards)
    expect(on(6)).toContain('softer:reply')
    expect(on(6)).not.toContain('want-water:reply')
    const lined: StudyEvent = { ...review('want-water:reply', at(5, 9)), kind: 'prioritize', rating: undefined }
    expect(on(6, [...knew, lined])).toContain('want-water:reply')
    const back = new Date(run(knew, at(6, 9), all).states.get('want-water:listen')!.due!).getDate()
    expect(back).toBeGreaterThanOrEqual(8)
    const asked = [...knew, review('want-water:listen', at(back, 9)), review('want-water:say', at(back, 9, 5))]
    expect(on(back + 2, asked)).not.toContain('want-water:reply')
    expect(on(back + 3, asked)).toContain('want-water:reply')
    // Hidden, it never comes back itself: what builds on it doesn't wait for that.
    const hide = (cardId: string): StudyEvent => ({ ...review(cardId, at(3, 9)), kind: 'suspend', rating: undefined })
    expect(on(6, [...knew, hide('want-water:listen'), hide('want-water:say')])).toContain('want-water:reply')
  })

  it('has no same-day steps: Got it = in two days, Not yet = tomorrow, never again today', () => {
    const good = run([...learnedDay1, review('want-water:reply', at(9, 9))], at(9, 9, 30))
    const g = good.states.get('want-water:reply')!
    expect(g.phase).toBe('review')
    expect(g.due! - at(9, 9)).toBeGreaterThanOrEqual(2 * 86_400_000 - 60 * MIN)
    const bad = run([...learnedDay1, review('want-water:reply', at(9, 9), 1)], at(9, 9, 30))
    expect(bad.states.get('want-water:reply')!.due! - at(9, 9)).toBeGreaterThanOrEqual(86_400_000 - 60 * MIN)
    expect(practiceIn(bad.queue.cards)).not.toContain('want-water:reply')
  })

  it('never puts two practice cards that share an answer on one day, before or after answering one', () => {
    // so-comfy, the phrase massage-good is answered with, has an answer card of its own.
    const linked: Deck = { ...deck, notes: deck.notes.map((n) => (n.id === 'so-comfy' ? { ...n, reply: reply('tae!'), practice: { reply: 3.7 } } : n)) }
    const s = settings({ practicePerDay: 10 })
    const events = [...learnedDay1, review('massage-good:reply', at(4, 9))]
    const due = run(events, at(20, 9), s, 'normal', linked).states.get('massage-good:reply')!.due!
    const day = new Date(due).getDate() + 1 // due after two days, and both of them are rest
    const before = practiceIn(run(events, at(day, 9), s, 'normal', linked).queue.cards)
    expect(before).toContain('massage-good:reply')
    expect(before).not.toContain('so-comfy:reply')
    const after = practiceIn(run([...events, review('massage-good:reply', at(day, 9, 5))], at(day, 9, 10), s, 'normal', linked).queue.cards)
    expect(after).not.toContain('so-comfy:reply')
    // Both begun and both due: one of them a day.
    const both = [...learnedDay1, review('massage-good:reply', at(4, 9)), review('so-comfy:reply', at(5, 9))]
    const states = run(both, at(20, 9), s, 'normal', linked).states
    const sameDay = new Date(Math.max(states.get('massage-good:reply')!.due!, states.get('so-comfy:reply')!.due!)).getDate() + 1
    const q = practiceIn(run(both, at(sameDay, 12), s, 'normal', linked).queue.cards).filter((id) => /^(massage-good|so-comfy):/.test(id))
    expect(q).toHaveLength(1)
  })

  it('holds a due practice review back while a sibling is studied that day', () => {
    const events = [...learnedDay1, review('want-water:reply', at(5, 9))]
    const due = run(events, at(20, 9)).states.get('want-water:reply')!.due!
    const day = new Date(due).getDate() + 1 // due after two days, and both of them are rest
    expect(practiceIn(run(events, at(day, 12)).queue.cards)).toContain('want-water:reply')
    const sibling = [...events, review('want-water:say', at(day, 11))]
    expect(practiceIn(run(sibling, at(day, 12)).queue.cards)).not.toContain('want-water:reply')
  })
})

describe('which practice cards come today', () => {
  const states = run([], at(5, 9)).states
  /** A ready card at `order`, sharing its answer with nothing else. */
  const ready = (id: string, order: number, patch: Partial<PracticeCandidate> = {}): PracticeCandidate => {
    return {
      state: { ...states.get('want-water:reply')!, card: { id: `${id}:reply`, noteId: id, kind: 'reply', order } },
      theme: id,
      hard: false,
      easy: false,
      notes: [id],
      answer: id,
      opens: id,
      ...patch,
    }
  }
  const pick = (cards: PracticeCandidate[], plan: Partial<PracticePlan> = {}) =>
    pickPractice(cards, { limit: 5, themes: new Map(), touched: new Set(), start: 0, before: [], today: [], ...plan }).map((s) => s.card.noteId)

  it('puts phrases he finds hard first, then deck order, then the ones he has long known', () => {
    const cards = [ready('hello', 1, { easy: true }), ready('a', 2), ready('b', 3), ready('hard', 90, { hard: true }), ready('c', 4)]
    expect(pick(cards)).toEqual(['hard', 'a', 'b', 'c', 'hello'])
    expect(pick(cards, { limit: 2 })).toEqual(['hard', 'a'])
  })

  it('takes at most two from a theme, counting the ones already started today', () => {
    const food = ['f1', 'f2', 'f3', 'f4'].map((id, i) => ready(id, i, { theme: 'food' }))
    expect(pick([...food, ready('x', 9)])).toEqual(['f1', 'f2', 'x'])
    expect(pick([...food, ready('x', 9)], { themes: new Map([['food', 1]]) })).toEqual(['f1', 'x'])
  })

  it('starts near his level with the phrases it skipped', () => {
    const cards = [1, 200, 740, 779, 790].map((n) => ready(`n${n}`, n))
    expect(pick(cards, { start: 782, limit: 4 })).toEqual(['n779', 'n790', 'n740', 'n200'])
  })

  it('brings the hand-picked ones first, among those he finds as hard', () => {
    const cards = [ready('a', 1), ready('third', 2, { best: 3 }), ready('known', 3, { easy: true, best: 1 }), ready('second', 80, { best: 2 }), ready('hard', 90, { hard: true })]
    expect(pick(cards)).toEqual(['hard', 'second', 'third', 'a', 'known'])
  })

  const sure = { answer: 'oksure', opens: 'ok' }
  const other = (n: number) => ({ answer: `other${n}`, opens: `other${n}` })
  const others = (n: number) => Array.from({ length: n }, (_, i) => other(i))
  /** One he lined up himself. */
  const linedUp = (id: string, order: number, answer: typeof sure) => {
    const c = ready(id, order, answer)
    return { ...c, state: { ...c.state, prioritized: true, prioritizedAt: at(4, 9) } }
  }

  it('the same answer doesn’t come back among the next ten new cards; the place goes to the next one, or stays empty', () => {
    const cards = [ready('a', 1, sure), ready('b', 2)]
    expect(pick(cards, { before: [sure, ...others(9)] })).toEqual(['b'])
    expect(pick(cards, { before: [sure, ...others(10)] })).toEqual(['a', 'b'])
    expect(pick([ready('a', 1, sure)], { before: [sure] })).toEqual([])
    // Nor twice on one day, whichever phrase it's from.
    expect(pick([ready('a', 1, sure), ready('b', 2, sure)])).toEqual(['a'])
    expect(pick(cards, { today: [sure] })).toEqual(['b'])
    // Today's are on top of the ten: he can't answer his way to it in an afternoon.
    expect(pick(cards, { before: [sure, ...others(9)], today: [other(20), other(21)] })).toEqual(['b'])
  })

  it('no two of a day begin alike, two days in a row may', () => {
    const [go, later] = [{ answer: 'suregoahead', opens: 'sure' }, { answer: 'surelater', opens: 'sure' }]
    expect(pick([ready('a', 1, go), ready('b', 2, later), ready('c', 3)])).toEqual(['a', 'c'])
    expect(pick([ready('b', 2, later)], { today: [go] })).toEqual([])
    expect(pick([ready('b', 2, later)], { before: [go] })).toEqual(['b'])
  })

  it('what he lined up comes, whatever it’s answered with', () => {
    expect(pick([linedUp('mine', 9, sure), ready('a', 1, sure), ready('b', 2)], { before: [sure], today: [sure] })).toEqual(['mine', 'b'])
  })

  it('an answer is its letters, and its beginning goes up to the first pause', () => {
    const of = (r: string) => answerOf({ reply: { km: '', r, en: '' } } as Note)
    expect(of('OK, sure!')).toEqual({ answer: 'oksure', opens: 'ok' })
    expect(of('Ok sure').answer).toBe('oksure')
    expect(of('Sure. Go ahead')).toEqual({ answer: 'suregoahead', opens: 'sure' })
    expect(of("I'm fine, thanks").opens).toBe('imfine')
    expect(of('knyom m’dong tiet').answer).toBe(of("Knyom m'dong tiet.").answer)
    expect(answerOf(undefined)).toEqual({ answer: '', opens: '' })
  })

  it('hard means missed lately (not on its first day), easy means known well for a month', () => {
    // want-water missed on day 1 only; softer missed on day 5 and right again since.
    const events = [
      ...learnedDay1,
      review('want-water:listen', at(1, 9, 4), 1),
      review('softer:listen', at(5, 9), 1),
      review('softer:listen', at(5, 9, 10)),
      review('softer:listen', at(7, 9)),
    ]
    const practice = practiceIn(run(events, at(10, 9), settings({ practicePerDay: 2, newPerDay: 0 })).queue.cards)
    expect(practice).toEqual(['softer:reply', 'hello:reply']) // the others come earlier in the deck
  })

  it('stays the same set all day, whatever he answers first', () => {
    const s = settings({ practicePerDay: 4, newPerDay: 0 })
    const morning = practiceIn(run(learnedDay1, at(9, 9), s).queue.cards)
    expect(morning).toHaveLength(4)
    for (const first of morning) {
      const rest = practiceIn(run([...learnedDay1, review(first, at(9, 9))], at(9, 9, 5), s).queue.cards)
      expect([first, ...rest].sort()).toEqual([...morning].sort())
    }
  })
})

describe('practice cards and the rest of the app', () => {
  it('are never left out by the starting level, which counts a skipped note as known', () => {
    const leveled = { ...deck, levels: [{ level: 1, pos: 9 }] }
    const s = settings({ levels: { km: 1 } })
    const days = [2, 3, 4].map((d) => review('thanks-much:listen', at(d, 9)))
    const { queue, states } = run(days, at(5, 9), s, 'normal', leveled)
    // Nothing learned before the cutoff, but massage-good, so-comfy, want-water and softer sit before the cutoff.
    expect(practiceIn(queue.cards)).toEqual(expect.arrayContaining(['massage-good:reply', 'want-water:reply']))
    expect(states.get('massage-good:reply')!.skipped).toBe(false)
    // Answering one doesn't bring the skipped note's phrase cards back.
    const after = run([...days, review('massage-good:reply', at(5, 9))], at(5, 10), s, 'normal', leveled)
    expect(after.states.get('massage-good:listen')!.skipped).toBe(true)
    expect(skipCount(leveled, after.states, 1)).toBe(skipCount(leveled, states, 1))
  })

  it('stay out of new phrases, the phrases started and the forecast', () => {
    const s = settings({ practicePerDay: 5 })
    const events = [...learnedDay1, review('want-water:reply', at(9, 9))]
    const { states } = run(events, at(9, 10), s)
    const stats = computeStats(deck, states, { events: [...events].sort(compareEvents), unsynced: new Set<string>(), version: 1, loaded: true }, s, at(9, 10))
    expect(stats.situations).toBe(1)
    // Its phrase was started on its own cards; a situation alone doesn't start one.
    const started = new Set(learnedDay1.map((e) => parseCardId(e.cardId).noteId)).size
    expect(countKnown(deck.notes, knowledgeMap(deck, states, s)).started).toBe(started)
    expect(tomorrowsQueue(deck, [...events].sort(compareEvents), s, at(9, 10)).queue.counts.new).toBeLessThanOrEqual(s.newPerDay)
  })

  it('are reported apart: practice answers don’t count as new phrases or repeats', () => {
    const now = new Date(2026, 0, 10, 12).getTime()
    const events = [review('hello:listen', at(9, 9)), review('want-water:scene', at(9, 9, 5)), review('want-water:scene', at(9, 9, 6), 1)]
    const [rep] = buildReports(events, {
      deviceId: 'd1',
      settings: DEFAULT_SETTINGS,
      now,
      reportedThrough: null,
      course: 'km',
      level: 0,
      app: 't',
      standalone: false,
      account: false,
    })
    expect(rep).toMatchObject({ reviews: 3, newCards: 1, repeats: 0, practice: { answers: 2, passes: 1, new: 1 } })
    // Practice tallies in their own list, which an older server strips rather than reject.
    expect(rep.cards.map((c) => c.id)).toEqual(['hello:listen'])
    expect(rep.practiceCards).toEqual([{ id: 'want-water:scene', answers: 2, fails: 1 }])
  })

  it('card ids are <note>:<kind>', () => {
    expect(cardId('dlg-a', 'turn')).toBe('dlg-a:turn')
  })
})

describe('otherAnswers', () => {
  const n = (id: string, r: string, answers?: string) => ({ id, r, lead: { answers } }) as unknown as Note
  it('the other answers the deck has to a question, not the one shown nor a part of it', () => {
    const q = { ...n('married', 'riep-kaa haey nov?'), reply: { r: 'Nov te, bong' } } as Note
    const deck = { notes: [q, n('not-yet', 'nov te', 'married'), n('young', 'knyom nov kmeng!', 'married'), n('else', 'baat', 'other')] } as unknown as Deck
    expect(otherAnswers(deck, q)).toEqual(['young'])
    // One from a topic only shows with a question of the same topic: he may not have picked it.
    const school = { ...n('teach', 'knyom tov bong-rien', 'married'), topic: 'school' } as Note
    expect(otherAnswers({ notes: [school] } as unknown as Deck, q)).toEqual([])
    expect(otherAnswers({ notes: [school] } as unknown as Deck, { ...q, topic: 'school' } as Note)).toEqual(['teach'])
  })
})

describe('otherWays', () => {
  const n = (id: string, r: string) => ({ id, r, km: r, words: [] }) as unknown as Note
  it('never offers the same words as another way to say it, nor the same words twice', () => {
    const deck = { notes: [n('hotel', 'How many people?'), n('table', 'How many people?'), n('guests', 'How many guests?')] } as unknown as Deck
    const ids = ['hotel', 'table', 'guests', 'gone']
    expect(otherWays(deck, ids, 'How many people?').map((x) => x.id)).toEqual(['guests'])
    expect(otherWays(deck, ids, 'How many for dinner?').map((x) => x.id)).toEqual(['hotel', 'guests'])
  })
})
