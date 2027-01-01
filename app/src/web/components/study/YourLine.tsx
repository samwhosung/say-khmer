// What the cards where the words are his own have in common: his line, still empty, a moment told in words, and one sentence the
// first time. "Answer them" (PracticeFaces) and his part in a conversation (TurnFront) use them.
import { useState, type ReactNode } from 'react'
import { useT } from '../../lib/i18n'
import { cn } from '../../lib/cn'
import { Bubble, BubbleLabel } from '../Bubble'

/**
 * His line, not said yet: on every card where the words are his own, so that what's missing is seen to be an answer and not a
 * translation. The answer side fills it (CouldSay). `children`: some help, in the place of the dots.
 */
export function YourLine({ className = 'w-48 low:w-52', children }: { className?: string; children?: ReactNode }) {
  const { you } = useT('study').dialogue
  return (
    // A tap in it is for the help, not for the card.
    <Bubble by="also" onClick={(e) => e.stopPropagation()} className={cn('flex min-h-19 shrink-0 flex-col px-4 pb-2 pt-2 low:min-h-12 low:flex-row low:items-center low:gap-2 low:px-3 low:py-1', className)}>
      <div aria-hidden>
        <BubbleLabel>{you}</BubbleLabel>
      </div>
      <div className="flex flex-1 items-center justify-center">
        {children || (
          <span aria-hidden className="text-[28px] leading-none tracking-[4px] text-accent">
            •••
          </span>
        )}
      </div>
    </Bubble>
  )
}

/** What happens, told as running text from the left (a headline in the middle would be a sentence to translate), then his empty bubble, with some help beside it. */
export function Moment({ text, hint, className }: { text: string; hint: ReactNode; className?: string }) {
  return (
    <div className={cn('flex w-full flex-col', className)}>
      <p className="text-left text-[21px] leading-normal text-pretty tiny:text-[19px] low:text-[17px]">{text}</p>
      <div className="mt-5 flex flex-wrap-reverse items-center justify-between gap-x-3 gap-y-1 low:mt-2">
        <div className="flex min-h-12 max-w-full items-center">{hint}</div>
        <YourLine className="ml-auto max-w-48 grow basis-36" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- once on a phone

/** The first answer card, the first conversation with a part for him, and the first phrase he could open. */
type First = 'reply' | 'turn' | 'tap'

/** A new name in December 2026, when the cards got their head (decisions/0024): whoever knew them from before reads it once more. */
const SEEN_KEY = (what: First) => `kd-task-seen-${what}`

/** Whether this is the first time on this phone, asked once. */
function firstOf(what: First): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY(what)) === '1') return false
    localStorage.setItem(SEEN_KEY(what), '1')
    return true
  } catch {
    return false // storage off: don't nag on every card
  }
}

/** One sentence under the head of the first card of each kind where the words are his own: this isn't a sentence to translate. */
export function FirstTime({ kind, className }: { kind: First; className?: string }) {
  const t = useT('cards').first
  const [first] = useState(() => firstOf(kind))
  if (!first) return null
  return <p className={cn('w-full text-[15px] leading-snug text-muted text-pretty', className)}>{t[kind]}</p>
}

/** Beside the first phrase that opens: the dotted line alone says nothing yet. */
export const TapHint = ({ className }: { className?: string }) => <FirstTime kind="tap" className={cn('text-center text-[14px] text-balance', className)} />
