// What the games with rounds have in common: some items, one after another, each right, missed or only seen; Undo; then the end, with
// another round or only what was missed. How a round is dealt is in lib/play/<game>.ts. A game puts it together like this
// (routes/play/WarmUp.tsx is one):
//
//   const { items, n, again, only } = useRounds('prices', (used, rng) => deal(pool, used, rng))
//   return <Play key={n} items={items} onAgain={again} onOnly={only} />        // a round of its own each time
//
//   const { at, item, right, asked, missed, answer, pass, undo } = useProgress('prices', items, (x) => x.id)
//   useRoundSound(files)                                                       // all it can play, slow ones too
//   const answers = useTwoAnswers(answer)
//   const end = useEndActions(onAgain, { missed: missed.length, only: () => onOnly(missed) })
//   if (!item) return <RoundEnd title={t.round.score(right, asked)} missed={…} actions={end} onUndo={undo} />
//   return <Round step={at} done={at} of={items.length} onUndo={undo} …>…</Round>
import { useCallback, useEffect, useState } from 'react'
import { useT } from '../../lib/i18n'
import { lately, newSeed, remember, seeded, type Kept, type Rng } from '../../lib/play/round'
import type { Action } from '../ui/ActionBar'
import { useLeave } from '../ui/useLeave'

type Deal<T> = (used: readonly string[], rng: Rng) => T[]

/**
 * A round's items, another one from `again`, and one of just some of them from `only` (then `whole` is false). `n` counts the rounds:
 * the key of what plays it.
 */
export function useRounds<T>(game: Kept, deal: Deal<T>): { items: T[]; n: number; whole: boolean; again: () => void; only: (items: T[]) => void } {
  const dealt = () => deal(lately(game), seeded(newSeed()))
  const [round, setRound] = useState(() => ({ items: dealt(), n: 0, whole: true }))
  const next = (items: T[], whole: boolean) => setRound({ items, n: round.n + 1, whole })
  return { ...round, again: () => next(dealt(), true), only: (items) => next(items, false) }
}

/** An item that is through. `right`: null where nothing could go wrong. `undo`: whether Undo brings it back. */
interface Through {
  at: number
  right: boolean | null
  undo: boolean
}

/**
 * Where he is in a round. `item` is undefined once all are through. An item counts as used from the moment it's shown, unless its
 * `id` is null.
 */
export function useProgress<T>(game: Kept, items: readonly T[], id: (item: T) => string | null) {
  const [through, setThrough] = useState<Through[]>([])
  const open = items.findIndex((_, i) => !through.some((x) => x.at === i))
  const at = open < 0 ? items.length : open
  const item = items.at(at)
  const itemId = item && id(item)
  useEffect(() => {
    if (itemId) remember(game, itemId)
  }, [game, itemId])
  // Of two taps before the screen has changed only the first counts.
  const end = useCallback((right: boolean | null, undo: boolean) => setThrough((all) => (all.some((x) => x.at === at) ? all : [...all, { at, right, undo }])), [at])
  const was = (right: boolean) => items.filter((_, i) => through.some((x) => x.at === i && x.right === right))
  const last = through.map((x) => x.undo).lastIndexOf(true)
  return {
    /** Its place in the round, from 0. */
    at,
    item,
    /** How many he had, of how many that asked something. */
    right: through.filter((x) => x.right).length,
    asked: through.filter((x) => x.right !== null).length,
    had: was(true),
    missed: was(false),
    /** Not yet or Got it. `{ undo: false }`: it was right or wrong by itself (a tap on one of four), so there's nothing to take back. */
    answer: useCallback((right: boolean, { undo = true } = {}) => end(right, undo), [end]),
    /** On from something that asks nothing. `{ undo: true }`: Undo brings it back, as it does a new phrase in study. Otherwise it goes past it, to the last answer. */
    pass: useCallback(({ undo = false } = {}) => end(null, undo), [end]),
    /** The last one he can take back, on the screen again; what came after it stays done. Undefined: nothing to take back. */
    undo: last < 0 ? undefined : () => setThrough(through.filter((_, i) => i !== last)),
  }
}

/**
 * What's next at the end of a round: done, and under it only what was missed, or another round where nothing was. `up`: where Done
 * leads from a deep link (useLeave).
 */
export function useEndActions(again: () => void, { missed = 0, only, up = '/' }: { missed?: number; only?: () => void; up?: string } = {}): readonly [Action, Action] {
  const t = useT('play').round
  const c = useT('common')
  return [{ label: c.done, run: useLeave(up) }, missed && only ? { label: t.onlyThese(missed), run: only } : { label: t.again, run: again }]
}
