import { Fragment, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import type { Work } from '../lib/work'

/**
 * What a session is made of, in words: promised (`left`) or `done`. New to him or not is all he plans by, so whatever he has met
 * before is a review: also saying it for the first time, and answering it. Zeros are left out; the first one says "phrases".
 */
export function useWorkWords(work: Work, tense: 'left' | 'done'): { sort: 'new' | 'review'; words: string }[] {
  const t = useT('counts')[tense]
  const counts = { new: work.new, review: work.say + work.review + work.practice }
  return (['new', 'review'] as const).filter((sort) => counts[sort] > 0).map((sort, i) => ({ sort, words: t[sort](counts[sort], i === 0) }))
}

/** Several short things in one line. Each stays whole where it fits (Khmer could break anywhere), and no line starts with a dot. */
export function DotLine({ parts }: { parts: ReactNode[] }) {
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="inline-block">
        {p}
        {i < parts.length - 1 && ' ·'}
      </span>
    </Fragment>
  ))
}
