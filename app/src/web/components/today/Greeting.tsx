import { useEffect, useMemo, useRef, useState } from 'react'
import type { Note } from '@shared/content'
import { playAudio } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { useCourse, useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { openerFor } from '../../lib/openers'
import { useStudyData } from '../../lib/scheduler'
import { useSyncStatus } from '../../lib/sync'
import { Phrase, phraseOf, replyOf } from '../Phrase'
import { formatDate } from '../ui/format'
import { WordHost } from '../word/WordHost'
import { SyncBadge } from './SyncBadge'

export type DayState = 'first' | 'todo' | 'done' | 'clear'

/**
 * The date, the quiet sync badge and a hello. The hello is a real opener for this time of day, once
 * he has met one ("nyam bai nov?" around noon, "Good evening"); until then a plain "Hello, Dara".
 */
export function Greeting({ name, state, waiting }: { name?: string; state: DayState; waiting: ReadonlySet<string> }) {
  const data = useStudyData()
  const opener = useMemo(
    () => (data ? openerFor(data.deck, data.states, data.settings, data.now, waiting) : null),
    [data, waiting],
  )
  // One line, always: where the date and the badge's words don't both fit, the second row is the date's, out of sight.
  const { status } = useSyncStatus()
  const words = status === 'offline' || status === 'error'
  return (
    <header className="pb-3 pt-3 sm:pt-8 low:pt-0">
      <div className={cn('-mr-2 flex min-h-11 items-center justify-between', words && 'h-11 flex-wrap-reverse content-end overflow-hidden')}>
        <p className={cn('text-[13px] font-medium text-muted', words && 'whitespace-nowrap')}>{formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <div className="ml-auto max-w-full">
          <SyncBadge />
        </div>
      </div>
      {opener ? <Opener key={opener.id} note={opener} /> : <Hello name={name} first={state === 'first'} />}
    </header>
  )
}

/**
 * The opener with its meaning, and under it the button an answer card has: it says what to say back and shows it in the same place, so
 * the Start button below doesn't move. Both open their words on a tap.
 */
function Opener({ note }: { note: Note }) {
  const { show } = useT('cards')
  const { targetLang } = useFace()
  const [answered, setAnswered] = useState(false)
  const reply = replyOf(note)
  const line = useRef<HTMLDivElement>(null)
  // The button is gone: its focus moves on to the answer.
  useEffect(() => {
    if (answered) line.current?.querySelector<HTMLElement>('[aria-labelledby]')?.focus({ preventScroll: true })
  }, [answered])
  return (
    <WordHost leaves>
      {/* The page's heading, for screen readers: a button with its words under it can't be one. */}
      <h1 lang={targetLang} className="sr-only">
        {note.r}
      </h1>
      <Phrase of={phraseOf(note, 'listen')} whose="theirs" size="md" />
      {reply && (
        <div ref={line} className="mt-1 min-h-11 khmer:min-h-12">
          {answered ? (
            <div className="animate-fade">
              <Phrase of={reply} whose="his" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAnswered(true)
                if (reply.audio) void playAudio(reply.audio)
              }}
              // Under the words, not under the play button.
              className="ml-9.5 inline-flex h-11 items-center rounded-full px-2.5 text-[15px] font-semibold text-accent transition-colors hover:bg-accent-soft"
            >
              {show.reply}
            </button>
          )}
        </div>
      )}
    </WordHost>
  )
}

function Hello({ name, first }: { name?: string; first: boolean }) {
  const wave = useRef<HTMLSpanElement>(null)
  const t = useT('today').greeting
  const course = useCourse()

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    wave.current?.animate(
      [0, 16, -8, 16, -4, 10, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })),
      { duration: 1200, delay: 300, easing: 'ease-in-out' },
    )
  }, [])

  return (
    <>
      <h1 lang={course === 'en' ? 'en' : undefined} className="text-[30px] font-bold leading-tight tracking-tight">
        <span className="text-accent">{t.hello}</span>
        {name ? `, ${name}` : ''}{' '}
        <span ref={wave} aria-hidden className="inline-block origin-[70%_80%]">
          👋
        </span>
      </h1>
      {first && <p className="mt-1 text-[15px] text-muted">{t.first}</p>}
    </>
  )
}
