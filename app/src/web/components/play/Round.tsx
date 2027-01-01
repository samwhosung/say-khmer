import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { CardKind } from '@shared/content'
import { stopSequence } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { useT } from '../../lib/i18n'
import { FlagSheet } from '../study/FlagSheet'
import { StudyTopBar } from '../study/StudyTopBar'
import { TaskHead, type Task, type Tone } from '../study/TaskHead'
import { ActionBar, useSettled, type Action, type Answer } from '../ui/ActionBar'
import { MoreBelow } from '../ui/MoreBelow'
import { WordHost } from '../word/WordHost'
import { useBarKeys } from './useBarKeys'

/**
 * The screen of every practice game, and nothing on it that study has somewhere else: close, Undo, how far along and the flag on
 * top, what to do in the card's head, and at the thumb the one quiet button or the two answers. In the middle the game puts the
 * cards of study themselves, or what it asks in their place, with a SideHeading in both sides for screen readers. Words open their
 * sheet and nothing leads away. What goes through a round is in useRounds.ts, its end in RoundEnd.tsx.
 *
 * `step` names what's being asked (its place in the round, say): a new one fades in, and taps meant for the one before don't count.
 * Showing the answer isn't a new step, but it starts at the top too.
 */
export function Round({
  name,
  step,
  done,
  of,
  onClose,
  onUndo,
  onPlay,
  big,
  onTap,
  answers,
  answersLabel,
  covered,
  flag,
  corner,
  task,
  tone,
  words,
  heard,
  answered,
  top,
  children,
}: {
  /** The game's name, for screen readers. */
  name: string
  step: string | number
  /** How many are through, out of how many: the bar. */
  done: number
  of: number
  onClose: () => void
  /** Takes back the last answer (useProgress); also u. Undefined: nothing to take back, as where a tap is right or wrong by itself. */
  onUndo?: () => void
  /** r and s: the voice of what's on the screen, and the slow one. */
  onPlay?: (slow: boolean) => void
  /** The big button; Space or Enter. Null keeps its place empty. */
  big?: Action | null
  /** A tap on the empty space, where that shows the answer as on the card in study. */
  onTap?: () => void
  /** The two answers instead (useTwoAnswers); 1 and 2. */
  answers?: readonly [Answer, Answer] | null
  /** What they answer, for screen readers. Default: the question of the head. */
  answersLabel?: string
  /** A sheet of the game's own is open over it: the keys are the sheet's. */
  covered?: boolean
  /** What the flag is about, once its answer shows: before, its sheet would give it away. `label`: what it's called where it isn't a card. */
  flag?: { id: string; kind?: CardKind; label?: string } | null
  /** In place of the flag. Only for the old number drill. */
  corner?: ReactNode
  /** What's asked, where it's something a study card asks too: the same head as there (decisions/0024). `answered`: on its answer side. */
  task?: Task | null
  /** Where the game has a question of its own: whose words count (TaskHead). */
  tone?: Tone
  /** Over a number, which is no phrase (TaskHead). */
  words?: { verb: string; back: string }
  /** A new phrase that only others say (TaskHead). */
  heard?: boolean
  answered?: boolean
  /** What's in it starts at the top and grows down, such as a talk. Otherwise a question stands in the middle and an answer starts at the top. */
  top?: boolean
  children: ReactNode
}) {
  const t = useT('play').round
  const { tasks } = useT('cards')
  const [wordOpen, setWordOpen] = useState(false)
  const [flagging, setFlagging] = useState<{ id: string; kind?: CardKind } | null>(null)
  const closeFlag = useCallback(() => setFlagging(null), [])
  const onWord = useCallback((open: boolean) => {
    setWordOpen(open)
    // A conversation stops there, as in study: nobody can read about a word and follow it.
    if (open) stopSequence()
  }, [])
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0
  }, [step, answered])
  useBarKeys(big, answers, covered || wordOpen || !!flagging, { undo: onUndo, play: onPlay })
  // The second tap of a double tap that brought this one up doesn't open it.
  const settled = useSettled(String(step))
  return (
    <WordHost leaves={false} onOpen={onWord}>
      <div className="fixed inset-0 z-40 flex flex-col bg-bg" role="region" aria-label={name}>
        <TaskHead task={task ?? null} tone={tone} answered={answered} words={words} heard={heard}>
          <StudyTopBar
            bar={of ? done / of : 0}
            round={{ steps: [done, of], flagLabel: flag?.label, corner }}
            onExit={onClose}
            onUndo={onUndo}
            onFlag={flag ? () => setFlagging(flag) : undefined}
          />
        </TaskHead>
        <main ref={main} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain" onClick={onTap && settled ? onTap : undefined}>
          <div
            key={step}
            className={cn('relative mx-auto flex min-h-full max-w-xl flex-col items-center px-5 pb-8 pt-6 animate-fade tiny:pt-4', !top && !answered && task !== 'look' && 'justify-center')}
          >
            {children}
          </div>
          <MoreBelow />
        </main>
        <ActionBar step={step} big={big} answers={answers} answersLabel={answersLabel ?? words?.back ?? (task ? tasks[task].back : t.howDidItGo)} />
      </div>
      <FlagSheet noteId={flagging?.id ?? null} cardKind={flagging?.kind} onClose={closeFlag} />
    </WordHost>
  )
}

/**
 * "Not yet" and "Got it" for Round's `answers`, in the words of the daily card. `own`: after an answer in his own words (in Khmer
 * the two are called something else there). `helped`: he looked at a help before, so Not yet is marked, and Space's.
 */
export function useTwoAnswers(onAnswer: (had: boolean) => void, { own, helped }: { own?: boolean; helped?: boolean } = {}): readonly [Answer, Answer] {
  const t = useT('study')
  const label = own ? t.ratingOwn : t.rating
  return [
    { label: label[1], tone: 'again', run: () => onAnswer(false), marked: helped },
    { label: label[3], tone: 'good', run: () => onAnswer(true) },
  ]
}
