// The line above a card's prompt (decisions/0010): part of the question, not a label. On an
// answer's Say front, what was said to him stands under it: without it nobody could tell what "Not yet" answers.
import type { ReactNode } from 'react'
import type { Cue } from '@shared/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { cn } from '../../lib/cn'

/** Who's talking, where: one line, read as the start of the question. */
export function CueLine({ children, compact, left, className }: { children: string; compact?: boolean; left?: boolean; className?: string }) {
  return (
    <p data-cue className={cn('max-w-md text-balance leading-snug', left ? 'text-left' : 'text-center', compact ? 'text-[14px] text-muted' : 'text-[16px] text-fg', className)}>
      {children}
    </p>
  )
}

/** What someone said to him, as plain text: in a bubble it would look like a card that wants an answer (decisions/0026). */
function SaidLine({ children, compact }: { children: string; compact?: boolean }) {
  const t = useT('study').faces
  return <p data-said className={cn('max-w-md text-center leading-snug text-balance text-muted', compact ? 'text-[14px]' : 'text-[16px] low:text-[15px]')}>{t.theySay(children)}</p>
}

/** A card side's cue: the line, then what was said to him. `compact` on the answer side, where it was the question. `left`: over their bubble, which stands there. */
export function CardCue({ cue, compact, left, className }: { cue: Cue; compact?: boolean; left?: boolean; className?: string }) {
  const { face } = useFace()
  return (
    <div className={cn('flex flex-col gap-1.5', !left && 'items-center', className)}>
      {cue.line && <CueLine compact={compact} left={left}>{cue.line}</CueLine>}
      {cue.said && <SaidLine compact={compact}>{face(cue.said).meaning}</SaidLine>}
    </div>
  )
}

/**
 * The front where he only listens: who and where, the voice, the help in the place of what it shows, and slow. The play button has
 * one place on all of them, whatever stands above and below it, so nothing moves when the spelling comes: the two halves beside it
 * are equal, and the lower one may be too full. `steady={false}`: between other things (the first run), only as high as what's in it.
 */
export function HeardFront({
  line,
  play,
  trouble,
  shown,
  steady = true,
  children,
}: {
  line?: string
  play: ReactNode
  trouble: ReactNode
  /** The spelling, or the button for it, or how far a conversation is. */
  shown?: ReactNode
  steady?: boolean
  /** The slow sound. */
  children: ReactNode
}) {
  return (
    <div className={cn('flex w-full flex-col items-center text-center', steady && 'flex-1')}>
      <div className={cn('flex flex-col items-center justify-end', steady && 'grow basis-0')}>{line && <CueLine className="mb-6 tiny:mb-4 low:mb-2">{line}</CueLine>}</div>
      {play}
      <div className={cn('relative flex w-full flex-col items-center', steady && 'min-h-0 grow basis-0')}>
        <div className="-mb-2 mt-2 empty:hidden low:mt-0">{trouble}</div>
        <div className={cn('mt-2 flex min-h-12 w-full shrink-0 flex-col items-center justify-center py-2 tiny:mt-1 tiny:py-0.5 low:mt-0 low:py-0', steady ? 'low:min-h-8' : 'low:min-h-3')}>{shown}</div>
        {/* On a phone held sideways there's no room under the spelling: beside the play button. */}
        <div className={cn('flex shrink-0 flex-wrap items-center justify-center gap-2', steady && 'low:landscape:absolute low:landscape:-top-13.5 low:landscape:left-1/2 low:landscape:ml-13 low:landscape:w-max low:landscape:flex-nowrap')}>{children}</div>
      </div>
    </div>
  )
}
