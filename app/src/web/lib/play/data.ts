// What the games are dealt from, and which of them have enough for a full round.
import { useMemo } from 'react'
import type { Deck } from '@shared/content'
import { readyDrill } from '../drill'
import { useStudyData } from '../scheduler'
import { metFrom, type Met } from './met'
import { readyPacks } from './packs'
import { readyPart } from './part'
import type { Game } from './round'

export interface PlayData {
  deck: Deck
  met: Met
  /** Only Pictures had it (round.ts, `Game`). */
  clear?: never
}

export const isReady: Record<Game, (d: PlayData) => boolean> = {
  packs: (d) => readyPacks(d.deck),
  part: (d) => readyPart(d.deck, d.met),
  prices: (d) => readyDrill(d.deck, d.met.words),
  pictures: () => false,
}

/** Live: it changes with every answer and every minute. A round takes its own copy (components/play/PlayGate.tsx). Null while loading. */
export function usePlayData(): PlayData | null {
  const data = useStudyData()
  const met = useMemo(() => data && metFrom(data), [data])
  return useMemo(() => data && met && { deck: data.deck, met }, [data, met])
}
