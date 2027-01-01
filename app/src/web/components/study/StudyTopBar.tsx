import type { ReactNode } from 'react'
import { Flag, MoreHorizontal, Undo2, X } from 'lucide-react'
import type { QueueCounts } from '../../lib/scheduler'
import { cn } from '../../lib/cn'
import { useT } from '../../lib/i18n'
import { IconButton } from '../ui/IconButton'
import { HEAD_MIDDLE } from './TaskHead'

/**
 * Exit, undo, how far he is, and the card's actions. No numbers: the bar only moves forward and is full at the end. A round of a game
 * has the same row (components/play/Round.tsx), but for the ⋯: what's in there is about the schedule.
 */
export function StudyTopBar({
  counts,
  bar,
  onExit,
  onUndo,
  onFlag,
  onMore,
  round,
}: {
  /** The queue by cards. Only data, for tests. */
  counts?: QueueCounts | null
  /** 0 to 1. */
  bar: number
  onExit: () => void
  /** Takes back the last answer. Missing: nothing to take back. */
  onUndo?: () => void
  onFlag?: () => void
  onMore?: () => void
  /** A round of a game: its bar counts `steps`, and its flag may be called something else, or be a button of the game's own (`corner`). */
  round?: { steps: Steps; flagLabel?: string; corner?: ReactNode }
}) {
  const t = useT('study').topBar
  const c = useT('common')
  const { progress } = useT('play').round
  return (
    <header className="shrink-0 pt-safe">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-1 px-2 max-[239px]:gap-0 max-[239px]:px-0">
        <IconButton label={round ? c.close : t.end} onClick={onExit}>
          <X size={22} />
        </IconButton>
        <IconButton label={t.undo} onClick={onUndo} disabled={!onUndo}>
          <Undo2 size={20} />
        </IconButton>
        <SessionBar bar={bar} steps={round?.steps} label={round ? progress : t.progress} counts={counts} className={HEAD_MIDDLE} />
        {round?.corner ?? (
          <IconButton label={round?.flagLabel ?? t.flag} onClick={onFlag} disabled={!onFlag}>
            <Flag size={19} />
          </IconButton>
        )}
        {!round && (
          <IconButton label={t.more} onClick={onMore} disabled={!onMore}>
            <MoreHorizontal size={22} />
          </IconButton>
        )}
      </div>
    </header>
  )
}

/** So many done, out of so many. */
export type Steps = readonly [done: number, of: number]

/** How far along a session is, here, at its end and on Today while one is open. `steps`: a screen reader hears "3 / 10" in place of a percentage. */
export function SessionBar({ bar, steps, label, counts, thin, className }: { bar: number; steps?: Steps; label: string; counts?: QueueCounts | null; thin?: boolean; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={steps ? steps[1] : 100}
      aria-valuenow={steps ? steps[0] : Math.round(bar * 100)}
      aria-valuetext={steps && steps.join(' / ')}
      data-new={counts?.new}
      data-learning={counts?.learning}
      data-due={counts?.review}
      data-practice={counts?.practice}
      className={cn('overflow-hidden bg-fg/10', thin ? 'h-1' : 'h-2 min-w-0 flex-1 rounded-full', className)}
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${bar * 100}%` }} />
    </div>
  )
}
