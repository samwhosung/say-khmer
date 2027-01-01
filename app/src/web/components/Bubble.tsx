import type { MouseEventHandler, ReactNode } from 'react'
import { cn } from '../lib/cn'

/**
 * A line of a talk, as in the drawings: theirs is a bubble in ink on the left, his is orange on the right.
 * `also`: his too, only the outline: another one that would do, or one he hasn't said yet. `faint`: said a while ago. `wide`: a
 * little wider than the page's text, for the answer a card is about: in a bubble as wide as that more answers would take a second line.
 */
export function Bubble({ by, faint, wide, onClick, className, children }: { by: 'them' | 'you' | 'also'; faint?: boolean; wide?: boolean; onClick?: MouseEventHandler; className?: string; children: ReactNode }) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-[20px] border-2',
        wide ? '-mx-2 self-stretch' : cn('max-w-[calc(100%-24px)] text-left low:max-w-full', by === 'them' ? 'self-start' : 'self-end'),
        by === 'them' ? 'their-bubble rounded-bl-[4px]' : 'rounded-br-[4px]',
        faint ? 'border-faint' : by === 'them' ? 'border-fg' : 'border-accent',
        by === 'you' && !faint && 'his-bubble bg-accent-soft',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** The small word on top of a bubble: "You could say", "Also works", a name. */
export function BubbleLabel({ children }: { children: ReactNode }) {
  return <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</div>
}
