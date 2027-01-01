// Heading out: the sets of phrases for one occasion.
import { dialogueAudio, isDialogue, noteAudio, phrasebookSide, type CardKind, type Deck, type Note, type Pack } from '@shared/content'
import { getNote } from '../content'
import type { DrillSet } from '../drill'
import type { Met } from './met'
import { hasPart } from './part'
import { freshFirst, type Rng } from './round'
import { pickedTopics } from '../topics'

export const findPack = (deck: Deck, id: string | undefined): Pack | undefined => deck.packs?.find((p) => p.id === id)

/** A set's phrases, in the order the evening goes. */
export const packNotes = (deck: Deck, pack: Pack): Note[] => pack.notes.flatMap((id) => getNote(deck, id) ?? [])

/** "12 of 18 met". */
export function packProgress(deck: Deck, pack: Pack, met: Met): { met: number; total: number } {
  const notes = packNotes(deck, pack)
  return { met: notes.filter((n) => met.seen.has(n.id)).length, total: notes.length }
}

/** Lines to send are picked and copied, not warmed up. */
export const canWarmUp = (deck: Deck, pack: Pack, met: Met): boolean => !pack.send && packNotes(deck, pack).some((n) => !isDialogue(n) && !met.hidden.has(n.id))

/** What `remember` keeps of a set he has warmed up (beside the lines of a set to send). */
export const warmedUp = (pack: Pack): string => `pack:${pack.id}`

/** What `remember` keeps of the set Today offers on a day. */
export const offeredOn = (day: number, pack: Pack): string => `${day}:${pack.id}`

/**
 * The set Today offers: another one each day, by turns one of his topics' and one of everyone's, out of those he hasn't been
 * through (warmed up on this phone, or every phrase met). `day` counts from his first answer; `offered` is what this phone has
 * shown (offeredOn, the latest last), so that it stays the same all day long and never comes twice in a row while there's another.
 * Never one to send or an 18+ one: Today is what others see over his shoulder.
 */
export function nextSet(deck: Deck, topics: readonly string[] | undefined, met: Met, used: readonly string[], day: number, offered: readonly string[]): Pack | undefined {
  const all = (deck.packs ?? []).filter((p) => !p.send && !p.adult)
  const isOpen = (p: Pack) => {
    const { met: n, total } = packProgress(deck, p, met)
    return n < total && !used.includes(warmedUp(p))
  }
  // One of each topic before a topic's second, in the topics' own order.
  const nth = (p: Pack) => all.filter((x) => x.topic === p.topic).indexOf(p)
  const picked = pickedTopics(deck, topics).map((t) => t.id)
  const his = all
    .filter((p) => p.topic && topics?.includes(p.topic) && isOpen(p))
    .sort((a, b) => nth(a) - nth(b) || picked.indexOf(a.topic!) - picked.indexOf(b.topic!))
  const everyones = all.filter((p) => !p.topic && isOpen(p))
  const last = offered.at(-1)
  const todays = [...his, ...everyones].find((p) => last === offeredOn(day, p))
  if (todays) return todays
  const lists = [his, everyones].filter((x) => x.length)
  const inTurn = lists.flatMap((_, i) => {
    const sets = lists[(day + i) % lists.length]
    const at = Math.floor(day / lists.length) % sets.length
    return [...sets.slice(at), ...sets.slice(0, at)]
  })
  return inTurn.find((p) => !last?.endsWith(`:${p.id}`)) ?? inTurn[0]
}

/**
 * Whose line it is in a warm-up: said to him if he only ever hears it, if he has an answer to it
 * ("How old are you?" is also his to ask, but tonight they ask him), or if the set says so ("Come
 * sit here" at the bar). Anything else he says, and what the set says is his ("Are you ready yet?" on a date).
 */
export const saidToHim = (pack: Pack, n: Note): boolean =>
  !pack.say?.includes(n.id) && (!n.dir.includes('S') || n.practice?.reply !== undefined || !!pack.hear?.includes(n.id))

/** Whose turn that makes it, and so whose voice. */
export const sideOf = (pack: Pack, n: Note): 'listen' | 'say' => (saidToHim(pack, n) ? 'listen' : 'say')

/** Whether he can be asked to answer it: it is said to him here, and daily study asks for its answer too. */
export const asksAnswer = (pack: Pack, n: Note): boolean => saidToHim(pack, n) && n.practice?.reply !== undefined && !!n.reply && n.reply.by !== 'them' && !n.reply.rest

// ---------------------------------------------------------------- a warm-up

/** A round has at most this many phrases, a few minutes before he heads out... */
export const WARM_UP = 10
/** ...and at most this many he has never seen. */
export const NEW_MAX = 5
/** So many cards on, a new phrase he was shown is asked. */
export const ASKED_AFTER = 3

/** One card of a round. */
export interface WarmUpStep {
  note: Note
  /** `look`: a phrase he has never seen. `part`: the conversation with him in his role. The others are the daily cards. */
  as: 'look' | 'listen' | 'say' | 'reply' | 'part'
  /** The card it is, for its faces and its sound. */
  kind: CardKind
  /** What it's answered with is still to come in this round: showing it here would be half of that card. */
  keepsAnswer?: true
}

/** What `remember` keeps of a phrase this set has asked: another set may still ask it. */
export const askedIn = (pack: Pack, n: Note): string => `${pack.id}:${n.id}`

/**
 * A round of Warm up. First what this set hasn't asked lately, then what it asked longest ago, all in the set's own order: the way
 * the evening goes. So whoever closes it in the middle goes on with the others next time. New phrases come as they do in study, and
 * are asked a few cards later. What he says he is to say; what is said to him he answers, or understands where his answer is still
 * to come or nobody could tell what it is. A conversation comes last. `asked` and `shown`: what this phone remembers, the latest last.
 */
export function dealWarmUp(deck: Deck, pack: Pack, met: Met, { asked, shown }: { asked: readonly string[]; shown: readonly string[] }, rng: Rng): WarmUpStep[] {
  const notes = packNotes(deck, pack).filter((n) => !met.hidden.has(n.id))
  const phrases = notes.filter((n) => !isDialogue(n))
  const here = `${pack.id}:`
  const used = asked.flatMap((x) => (x.startsWith(here) ? [x.slice(here.length)] : []))
  const isNew = (n: Note) => !met.seen.has(n.id) && !shown.includes(n.id) && !used.includes(n.id)
  const known = freshFirst(phrases.filter((n) => !isNew(n)), used, rng)
  const waiting = known.filter((n) => !used.includes(n.id))
  const picked = new Set([...waiting, ...phrases.filter(isNew).slice(0, NEW_MAX), ...known.slice(waiting.length)].slice(0, WARM_UP))

  const inOrder = phrases.filter((n) => picked.has(n))
  const fresh = inOrder.filter(isNew).length
  /** `keep`: so many new ones are asked only after all the others have come up. */
  const lay = (keep: number) => {
    const order: { note: Note; look?: true }[] = []
    const toAsk: { note: Note; from: number }[] = []
    let asks = 0
    let soon = false
    const ask = () => {
      const { note, from } = toAsk.shift()!
      // The last card of all may come sooner: there is nothing left to put before it.
      if (++asks < fresh && order.length < from) soon = true
      order.push({ note })
    }
    for (const note of inOrder) {
      if (toAsk.length && order.length >= toAsk[0].from && fresh - asks > keep) ask()
      if (isNew(note)) toAsk.push({ note, from: order.length + ASKED_AFTER })
      order.push({ note, ...(isNew(note) && { look: true }) })
    }
    while (toAsk.length) ask()
    return { order, soon }
  }
  // Two new ones at the very end would be asked one card after they were shown: then those before them wait, and come in between.
  const ways = Array.from({ length: fresh + 1 }, (_, keep) => lay(keep))
  let order = ways.find((w) => !w.soon)?.order
  if (!order) {
    // Those two are the only new ones: they are shown before the last phrase he knows, and still asked last.
    order = ways[0].order
    const shows = order.filter((x) => x.look)
    const asks = order.filter((x) => !x.look)
    const before = Math.max(0, asks.length - shows.length - 1)
    order = [...asks.slice(0, before), ...shows, ...asks.slice(before)]
  }

  const steps = order.map(({ note, look }, i): WarmUpStep => {
    const { reply } = note
    const comes = !!reply && order.slice(i + 1).some(({ note: n }) => n.id === reply.noteId || n.r === reply.r)
    const side = sideOf(pack, note)
    const as = look ? 'look' : asksAnswer(pack, note) && met.seen.has(note.id) && !comes ? 'reply' : side
    return { note, as, kind: as === 'look' ? side : as, ...(comes && { keepsAnswer: true }) }
  })
  const talk = notes.find(isDialogue)
  if (!talk) return steps
  const his = met.seen.has(talk.id) && hasPart(talk)
  return [...steps, { note: talk, as: his ? 'part' : 'listen', kind: his ? 'turn' : 'listen' }]
}

/** What its page and its warm-up play by themselves, at normal speed: about 30 small clips. Once he opens it, all the rest too (components/play/packClips.ts). */
export const packSounds = (deck: Deck, pack: Pack): string[] =>
  packNotes(deck, pack).flatMap((n) =>
    isDialogue(n) ? dialogueAudio(n) : [noteAudio(n, phrasebookSide(n)).audio, ...(saidToHim(pack, n) ? [noteAudio(n, 'listen').audio] : [])],
  )

/** The sets that lead on to the number drill, and to which part of it (lib/drill.ts). */
export const PACK_DRILL: Readonly<Record<string, DrillSet>> = { 'market-run': 'prices', money: 'prices', 'phone-call': 'phones', 'phone-at-work': 'phones' }

/** The sets are for learning too, so they're there as soon as the deck has them. */
export const readyPacks = (deck: Deck): boolean => !!deck.packs?.length
