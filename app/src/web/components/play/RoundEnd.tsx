import { useState, type ReactNode } from 'react'
import { Undo2 } from 'lucide-react'
import { useDrawings } from '../../lib/art'
import { useT } from '../../lib/i18n'
import { HearRow } from '../HearRow'
import { phraseKey, type EndPhrase } from '../study/endPicks'
import { SessionBar } from '../study/StudyTopBar'
import { useTapGuard, type Action } from '../ui/ActionBar'
import { Button } from '../ui/Button'
import { EndTitle } from '../ui/EndScreen'
import { IconButton } from '../ui/IconButton'
import { MoreBelow } from '../ui/MoreBelow'
import { WordHost } from '../word/WordHost'
import { useBarKeys } from './useBarKeys'

/**
 * The end of a round: how it went, everything he missed, each to hear and to open, and what's next (useEndActions), the first as the
 * big button. The list scrolls, the buttons stay in sight on every phone. It starts at the top and not in the middle, so that
 * nothing above moves when a phrase opens.
 */
export function RoundEnd({
  title,
  sub,
  missed = [],
  actions,
  onUndo,
  children,
}: {
  /** "9 of 12" */
  title: string
  /** Under `children`: the score, where the title is something else. */
  sub?: string
  missed?: EndPhrase[]
  actions: readonly [Action, ...Action[]]
  /** Takes back the last answer (useProgress). */
  onUndo?: () => void
  /** Right under the title. */
  children?: ReactNode
}) {
  const t = useT('play').round
  const { undo } = useT('study').topBar
  const [wordOpen, setWordOpen] = useState(false)
  useBarKeys(actions[0], null, wordOpen, { undo: onUndo })
  // The last answer was tapped right here: its second tap mustn't leave the screen unread.
  const tap = useTapGuard('end')
  const drawings = useDrawings()
  const rows = [...new Map(missed.map((p) => [phraseKey(p), p])).values()]
  const drawn = rows.some((p) => p.noteId && drawings[p.noteId])
  return (
    <WordHost leaves={false} onOpen={setWordOpen}>
      <div className="fixed inset-0 z-40 flex flex-col bg-bg">
        <div className="shrink-0 pt-safe">
          <SessionBar bar={1} label={t.progress} thin />
        </div>
        <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* As after a session on the right: on the left it would look like the way out. It scrolls along, or it would lie on the list. */}
          {onUndo && (
            <IconButton label={undo} onClick={onUndo} className="absolute right-2 top-1 z-10">
              <Undo2 size={20} />
            </IconButton>
          )}
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col items-center px-6 pb-8 pt-[12vh] text-center max-[339px]:px-3 animate-rise short:pt-14 low:landscape:pt-5">
            <EndTitle>{title}</EndTitle>
            {children}
            {sub && <p className="mt-1.5 text-[15px] text-muted text-balance tabular-nums">{sub}</p>}
            {rows.length > 0 && (
              <section aria-labelledby="missed" className="mt-6 w-full short:mt-3">
                <h2 id="missed" className="mb-1 px-3 text-left text-[13px] font-semibold text-muted max-[259px]:px-1">
                  {t.missed}
                </h2>
                <ul>
                  {rows.map((p) => (
                    <li key={phraseKey(p)}>
                      <HearRow phrase={p} indent={drawn} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="mt-6 text-[13px] text-muted text-balance short:mt-3">{t.justForFun}</p>
          </div>
          <MoreBelow />
        </main>
        <footer className="shrink-0 pb-safe">
          <div className="mx-auto flex max-w-md flex-col gap-2 px-6 pb-6 pt-2 short:gap-1 short:pb-3 low:landscape:max-w-2xl low:landscape:flex-row">
            {actions.map((a, i) => (
              <Button key={a.label} size={i ? 'md' : 'lg'} variant={i ? 'ghost' : 'primary'} block {...tap(a.run)}>
                {a.label}
              </Button>
            ))}
          </div>
        </footer>
      </div>
    </WordHost>
  )
}
