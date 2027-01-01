import { useCallback, useState } from 'react'
import type { Dialogue } from '@shared/content'
import { playDialogue, stopSequence } from '../../lib/audio'
import { useT } from '../../lib/i18n'
import { DialogueBack } from '../Dialogue'
import { FlagSheet } from '../study/FlagSheet'
import { StudyTopBar, type Steps } from '../study/StudyTopBar'
import { TaskHead } from '../study/TaskHead'
import { useTapGuard, type Action } from '../ui/ActionBar'
import { Button } from '../ui/Button'
import { MoreBelow } from '../ui/MoreBelow'
import { useFocusFirst } from '../ui/useFocusFirst'
import { WordHost } from '../word/WordHost'
import { useBarKeys } from './useBarKeys'

/**
 * After a conversation: the whole of it to hear again and read, every line a phrase to open. Not RoundEnd: nothing was scored, so there's
 * nothing but the talk, under the same top row as before. It scrolls and the buttons stay at the thumb; the first is the big one.
 */
export function ConversationEnd({
  note,
  steps,
  actions,
  onClose,
  onUndo,
}: {
  note: Dialogue
  /** The bar, full now. */
  steps: Steps
  actions: readonly [Action, ...Action[]]
  onClose: () => void
  /** Back to his last turn. */
  onUndo: () => void
}) {
  const t = useT('play')
  const [wordOpen, setWordOpen] = useState(false)
  const [flagging, setFlagging] = useState(false)
  const closeFlag = useCallback(() => setFlagging(false), [])
  const onWord = useCallback((open: boolean) => {
    setWordOpen(open)
    // As in study: nobody can read about a word and follow a talk.
    if (open) stopSequence()
  }, [])
  useBarKeys(actions[0], null, wordOpen || flagging, { undo: onUndo, play: (slow) => void playDialogue(note, slow) })
  const tap = useTapGuard('end')
  return (
    <WordHost leaves={false} onOpen={onWord}>
      <div className="fixed inset-0 z-40 flex flex-col bg-bg">
        <TaskHead task={null} tone="theirs">
          <StudyTopBar bar={1} round={{ steps }} onExit={onClose} onUndo={onUndo} onFlag={() => setFlagging(true)} />
        </TaskHead>
        <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto max-w-xl px-5 pb-8 pt-4 animate-rise tiny:pt-2.5">
            <h1 ref={useFocusFirst()} tabIndex={-1} className="mb-3 text-center text-[17px] font-semibold leading-tight text-balance outline-none low:mb-1.5">
              {t.part.whole}
            </h1>
            <DialogueBack note={note} played />
            <p className="mt-6 text-center text-[13px] text-muted text-balance">{t.round.justForFun}</p>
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
      <FlagSheet noteId={flagging ? note.id : null} cardKind="turn" onClose={closeFlag} />
    </WordHost>
  )
}
