import { useEffect, useRef, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useT } from '../../lib/i18n'
import { useTapGuard } from '../ui/ActionBar'
import { isTyping } from '../ui/keys'

export interface Choice {
  key: string
  children: ReactNode
  /** What it's called where its text alone doesn't do. */
  name?: string
}

/**
 * What he may have heard, to tap: a tap is right or wrong by itself, and says so where it was made. The number keys pick, too.
 * They stay at the lower edge of the screen, where the finger is, and what comes up above them scrolls behind them: whether he was right
 * is in sight on every phone. Put them last in a screen that's as high as its question.
 * `aside`: on a phone held sideways there's no room for them under the words. Once it's answered they stand in a column beside them (the
 * screen puts the two in a row). There, and with very big phone text, those that were neither right nor his leave.
 * `onPick` also comes once it's answered (`picked`), for words to hear again; those don't step back then (`stays`).
 */
export function Choices({ step, choices, answer, picked, onPick, stays, aside, className }: { step: number; choices: Choice[]; answer: number; picked: number | null; onPick: (i: number) => void; stays?: boolean; aside?: boolean; className?: string }) {
  const t = useT('enapp').drill
  const answered = picked !== null
  // On a phone turned sideways Next comes up where an answer was tapped, and the next answers where Next was.
  const tap = useTapGuard(`${step}:${answered}`)
  const now = useRef({ onPick, answered, n: choices.length })
  useEffect(() => {
    now.current = { onPick, answered, n: choices.length }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { onPick, answered, n } = now.current
      if (answered || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return
      if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) onPick(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    // Down to the edge of the screen, over its padding, with a fade where the words go behind it.
    <div
      data-fade
      className={cn(
        'sticky bottom-0 z-10 -mb-8 -mt-4 flex w-full justify-center bg-linear-to-t from-bg from-[calc(100%-1rem)] to-transparent pb-8 pt-4 tiny:pb-3',
        'low:landscape:static low:landscape:m-0 low:landscape:bg-none low:landscape:p-0',
        aside && answered && 'low:landscape:order-first low:landscape:w-36 low:landscape:shrink-0',
      )}
    >
      <div data-answers role="group" aria-label={t.answers} className={cn('grid w-full max-w-md grid-cols-2 gap-3 tiny:gap-2', className, aside && answered && 'low:landscape:flex low:landscape:flex-col')}>
        {choices.map((c, i) => {
          const right = i === answer
          const mark = answered && (right || i === picked)
          return (
            <button
              key={c.key}
              type="button"
              {...tap(() => onPick(i))}
              aria-label={c.name}
              className={cn(
                'relative flex min-h-16 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center text-[17px] font-semibold leading-tight text-balance tabular-nums transition-[background-color,opacity,box-shadow] duration-200 select-none tiny:min-h-13',
                // A 320 px phone at 150 %: a phone number takes two lines instead of three, and the play button above stays free.
                'max-[230px]:min-h-13 max-[230px]:px-1 max-[230px]:py-1',
                aside && answered && !mark && !stays && 'low:hidden',
                aside && answered && !stays && picked === answer && 'low:col-span-2',
                !answered && 'bg-surface ring-1 ring-line hover:bg-surface-2 active:scale-[0.98]',
                answered && (right ? 'bg-good-soft ring-2 ring-good' : i === picked ? 'bg-again-soft ring-2 ring-again' : cn('bg-surface ring-1 ring-line', stays ? 'hover:bg-surface-2' : 'opacity-45')),
              )}
            >
              {c.children}
              {mark && (
                <>
                  {!c.name && <span className="sr-only"> {right ? t.rightAnswer : t.yourAnswer}</span>}
                  <span aria-hidden className={cn('absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full text-bg ring-2 ring-bg', right ? 'bg-good' : 'bg-again')}>
                    {right ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
