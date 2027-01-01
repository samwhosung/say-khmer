// A conversation with a part for him (decisions/0009): it stops at each of his lines. He says it out loud, then hears it and
// compares, and goes on when he's ready. The card drives the footer button and the keys through `onAction`.
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import type { Dialogue, DialogueLine } from '@shared/content'
import { playAudio, playSequence, stopAudio, useAudioTrouble, useSequence, wontLoad } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { useDeck } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { saidLines } from '../../lib/play/part'
import { useSettings } from '../../lib/settings'
import type { TurnStep } from '../../lib/studySession'
import { Bubble, BubbleLabel } from '../Bubble'
import { topOf } from '../PhraseTop'
import { Roman } from '../RomanText'
import { PlayButton, RoundPlay, SequencePlayButton, SequenceSlowButton } from '../ui/PlayButton'
import { chipsOf, OpenPhrase, useAlone, WordPlace } from '../word/tap'
import { WordChips } from '../WordChips'
import { FrontButton } from './FrontButton'
import { Hint } from './Hint'
import { stop } from './SideHeading'
import { CardPhrase, SoundTrouble } from './SoundTrouble'
import { taskOf } from './TaskHead'
import { FirstTime, Moment } from './YourLine'

/**
 * "Go on" turns into "Skip to my turn" by itself when their reply starts, and a tap already on its
 * way to "Go on" mustn't cut the reply off. That's reaction time, so it's longer than the bottom
 * bar's guard against double taps (SETTLE_MS).
 */
const REPLY_STARTED_MS = 800

/** What the footer's big button (and Space, Enter) does right now; null = the card is done. */
export interface FrontAction {
  label: string
  run: () => void
  /** Back to his last turn. Missing: he hasn't had one. */
  undo?: () => void
  /** The voice that was heard last, or the slow one. */
  play?: (slow: boolean) => void
}

const turnKey = (note: Dialogue, at: number, slow = false) => `${note.id}:turn:${at}${slow ? ':slow' : ''}`

export function TurnFront({
  note,
  autoplay,
  from,
  onStep,
  onAction,
  onDone,
}: {
  note: Dialogue
  autoplay: boolean
  /** It opens at this line of his: he came back from the end. */
  from?: number
  onStep: (step: TurnStep) => void
  onAction: (a: FrontAction | null) => void
  /** The conversation is over: show the back. */
  onDone: () => void
}) {
  const { dialogue: t, faces } = useT('study')
  const { tasks } = useT('cards')
  const { face, targetLang } = useFace()
  const opened = useContext(OpenPhrase)
  const place = useContext(WordPlace)
  const lines = note.lines
  const nextYou = useCallback((i: number) => {
    let j = i
    while (j < lines.length && !lines[j].you) j++
    return j
  }, [lines])
  const first = nextYou(0)
  const [step, setStep] = useState<TurnStep>(() => (from !== undefined ? { mode: 'yours', at: from } : first === 0 ? { mode: 'yours', at: 0 } : { mode: 'idle', at: 0 }))
  /** His turns where he opened the hint, and where he asked what they said. Their lines whose sound wouldn't load. */
  const [hinted, setHinted] = useState<Set<number>>(() => new Set())
  const [asked, setAsked] = useState<Set<number>>(() => new Set())
  const [unheard, setUnheard] = useState<Set<number>>(() => new Set())
  /** The first tap folds the explanation away: from then on the room is for the conversation. */
  const [touched, setTouched] = useState(from !== undefined)
  // Each start of playback gets a token; a promise from an older one does nothing.
  const token = useRef(0)
  /** He has tapped something in the talk while they were talking: another sound, or a word to read about. */
  const lookedBack = useRef(false)

  /**
   * Play their lines from `i` up to his next turn. `tapped`: he asked for it, so if the browser
   * won't play them the conversation moves on anyway rather than leaving the card stuck. Stopped
   * autoplay just waits for a tap, and so does a talk he stopped himself by looking back. Lines that won't load are shown instead (below).
   */
  const runFrom = useCallback(
    (i: number, tapped = false) => {
      const my = ++token.current
      lookedBack.current = false
      if (i >= lines.length) return setStep({ mode: 'done' })
      const j = nextYou(i)
      if (j === i) return setStep({ mode: 'yours', at: i })
      setStep({ mode: 'playing', at: i, to: j })
      const files = lines.slice(i, j).map((l) => l.audio)
      void playSequence(files, turnKey(note, i)).then((ok) => {
        if (token.current !== my || (!ok && wontLoad(files))) return
        if (!ok && (!tapped || lookedBack.current)) return setStep({ mode: 'idle', at: i })
        setStep(j >= lines.length ? { mode: 'done' } : { mode: 'yours', at: j })
      })
    },
    [lines, nextYou, note],
  )

  const showMine = useCallback(
    (at: number) => {
      token.current++
      setStep({ mode: 'model', at })
      // It stays until he taps "Go on": this is the moment to compare. With automatic sound off it has its play button.
      if (autoplay) void playAudio(lines[at].audio)
      else stopAudio()
    },
    [autoplay, lines],
  )

  // Start: their opening lines play by themselves when autoplay is on.
  useEffect(() => {
    if (autoplay && step.mode === 'idle') runFrom(step.at)
    else stopAudio() // whatever the last card was playing
    return () => {
      token.current++
    }
    // Once per card (the card remounts for each new card).
  }, [])

  useEffect(() => () => stopAudio(), [])

  /** Their lines are over (skipped, or they won't load): on to his turn at `to`, or the end. */
  const endRun = (to: number) => {
    token.current++
    stopAudio()
    setStep(to >= lines.length ? { mode: 'done' } : { mode: 'yours', at: to })
  }

  /** The lines before his current turn (to hear them again), at either speed. */
  const before = (at: number) => {
    let i = at
    while (i > 0 && !lines[i - 1].you) i--
    return { from: i, files: lines.slice(i, at) }
  }
  const at = step.mode === 'done' ? lines.length : step.at

  // Their lines won't load, as they talk or when he wants to hear them again: he reads them instead, and goes on.
  const heard = step.mode === 'playing' ? { from: step.at, files: lines.slice(step.at, step.to) } : step.mode === 'yours' ? before(at) : { from: at, files: [] }
  const noSound = useAudioTrouble(heard.files.flatMap((l) => [l.audio, l.audioSlow])) !== null
  useEffect(() => {
    if (!noSound) return
    setUnheard((s) => new Set([...s, ...heard.files.map((_, k) => heard.from + k)]))
    if (step.mode === 'playing') endRun(step.to)
  }, [noSound])

  const talk = useRef<HTMLDivElement>(null)
  const now = useRef<HTMLDivElement>(null)
  const mine = useRef<HTMLLIElement>(null)
  useEffect(() => {
    const page = talk.current!.closest('main')
    const it = step.mode === 'model' ? mine.current : at > 0 ? now.current : null
    if (!page || !it) return void page?.scrollTo(0, 0)
    const { scrollTop } = page
    const { minHeight } = talk.current!.style
    const bring = () => {
      if (!talk.current) return
      talk.current.style.minHeight = minHeight
      bringUp(it, page, talk.current, scrollTop)
    }
    bring()
    // The head over it changes right after this, and may leave more room or less.
    const seen = new ResizeObserver(bring)
    seen.observe(page)
    const timer = setTimeout(() => seen.disconnect(), 250)
    return () => {
      clearTimeout(timer)
      seen.disconnect()
    }
  }, [step])

  /** His line gets small again as he goes on. Where the talk is longer than the screen it keeps its height then, or all of it would slide down and up again. */
  const keepHeight = (on: boolean) => {
    // The talk is over and its end is coming up: a key can still arrive here.
    if (!talk.current) return
    const { style, offsetHeight } = talk.current
    style.minHeight = on && talk.current.closest('main')?.scrollTop ? `${offsetHeight}px` : ''
  }

  /** When the step last changed by itself: a tap meant for the button before it does nothing. */
  const changedAt = useRef(0)

  // The footer button and the keys follow the step.
  useEffect(() => {
    changedAt.current = Date.now()
    onStep(step)
    if (step.mode === 'done') {
      onAction(null)
      onDone()
      return
    }
    const last = saidLines(note, step).at(-1)
    const offer = (label: string, run: () => void) =>
      onAction({
        label,
        run: () => {
          setTouched(true)
          keepHeight(step.mode === 'model')
          opened.set(null) // what he looked at a moment ago: the room is for what comes now
          run()
        },
        undo:
          last === undefined
            ? undefined
            : () => {
                token.current++
                stopAudio()
                keepHeight(false)
                opened.set(null)
                setStep({ mode: 'yours', at: last })
              },
        play: (slow) => {
          if (step.mode === 'playing') return // they are talking
          if (step.mode === 'model') return void playAudio(slow ? lines[at].audioSlow : lines[at].audio)
          const { from, files } = before(at)
          if (files.length) void playSequence(files.map((l) => (slow ? l.audioSlow : l.audio)), turnKey(note, from, slow))
        },
      })
    if (step.mode === 'idle') offer(step.at === 0 ? t.start : t.goOn, () => runFrom(step.at, true))
    else if (step.mode === 'playing')
      offer(step.to >= lines.length ? t.skipToEnd : t.skip, () => {
        // "Go on" turns into this as their reply starts: a tap aimed at "Go on" mustn't cut it off.
        if (Date.now() - changedAt.current < REPLY_STARTED_MS) return
        endRun(step.to)
      })
    else if (step.mode === 'yours') offer(t.showMyLine, () => showMine(step.at))
    else
      offer(t.goOn, () => {
        stopAudio()
        runFrom(step.at + 1, true)
      })
  }, [step])

  const playingRun = useSequence(step.mode === 'playing' ? lines.slice(step.at, step.to).map((l) => l.audio) : [], step.mode === 'playing' ? turnKey(note, step.at) : '-')
  /** Their line that's being said right now. */
  const speaking = step.mode === 'playing' ? step.at + (playingRun.index ?? 0) : -1

  const yourAt = step.mode === 'yours' ? step.at : -1
  const yours = yourAt >= 0 ? lines[yourAt] : null
  /** What he answers: what they said right before his turn. */
  const prev = yours ? before(at) : null
  /** Their lines up to here he has answered: nothing is given away any more, so each is a phrase to open. */
  const readable = step.mode === 'model' ? at : before(at).from
  const asks = tasks[taskOf(note, 'turn', step)]
  /** The talk so far, up to the line that is said, or the one of his that is shown. */
  const said = step.mode === 'playing' ? speaking + 1 : step.mode === 'model' ? at + 1 : at

  // Until he has answered, their words can be looked up as on an answer card.
  const alone = useAlone()

  const [firstWord, ...rest] = yours?.r.split(' ') ?? []
  // One word would be the whole answer. The button keeps its place under the word, so that the bubble beside it stays as it is.
  const hint = rest.length === 0 ? null : (
    <div className={cn('grid items-center *:col-start-1 *:row-start-1', !yours?.cue && 'justify-items-end')}>
      {hinted.has(yourAt) && (
        <Hint>
          <Roman r={`${firstWord} …`} lang={targetLang} size="text-[20px]" />
        </Hint>
      )}
      <div className={cn(hinted.has(yourAt) && 'invisible')}>
        <FrontButton onClick={() => setHinted((h) => new Set(h).add(yourAt))} icon={<Lightbulb size={15} />}>
          {faces.firstWord}
        </FrontButton>
      </div>
    </div>
  )
  return (
    <div ref={talk} className="flex w-full max-w-md flex-col">
      {/* The talk so far. Theirs are only to hear until he has answered them, unless they couldn't be heard or he asks. */}
      <ol className="flex w-full flex-col gap-2" onClickCapture={() => (lookedBack.current = true)}>
        {lines.slice(0, said).map((l, i) => {
          if (step.mode === 'model' && i === at) return <MyLine key={`mine ${i}`} line={l} ref={mine} />
          const turn = nextYou(i)
          const shown = !l.you && i >= readable && asked.has(turn)
          if (l.you || unheard.has(i) || i < readable || shown) {
            // While they talk he can read along: the words open, and it goes on.
            const line = <CardPhrase of={l} whose={l.you ? 'his' : 'theirs'} quiet={() => step.mode === 'playing'} />
            return (
              <li key={i} className="flex flex-col">
                <Bubble by={l.you ? 'you' : 'them'} faint={i < at - 1} className="min-w-3/5 px-2.5 py-1">
                  <span className="sr-only">{l.you ? t.you : l.who}</span>
                  <WordPlace.Provider value={i < readable ? place : alone}>{shown && i === before(turn).from ? <Hint>{line}</Hint> : line}</WordPlace.Provider>
                </Bubble>
              </li>
            )
          }
          // The last thing they said before his line, however many lines: here he can hear it again, or see what it was.
          const last = prev !== null && i === at - 1
          return (
            <li key={i} className="flex flex-col">
              <Bubble by="them" faint={!last && i !== speaking} className={cn('flex items-center', last ? 'flex-col items-start gap-1 p-1.5 pr-3 low:landscape:flex-row low:landscape:items-center' : 'px-3.5 py-1')}>
                <span className="sr-only">{l.who}</span>
                {last ? (
                  <>
                    <div className="flex items-center gap-2.5">
                      <SequencePlayButton files={prev.files.map((x) => x.audio)} seqKey={turnKey(note, prev.from)} variant="ink" label={t.replay} />
                      <SequenceSlowButton files={prev.files.map((x) => x.audioSlow)} seqKey={turnKey(note, prev.from, true)} />
                    </div>
                    <FrontButton onClick={() => setAsked((a) => new Set(a).add(at))} icon={<Lightbulb size={15} />}>
                      {faces.showTheirs}
                    </FrontButton>
                  </>
                ) : (
                  <span aria-hidden className={cn('text-[17px] leading-6 tracking-[2px]', i === speaking ? 'animate-pulse' : 'text-muted')}>
                    •••
                  </span>
                )}
              </Bubble>
            </li>
          )
        })}
      </ol>

      {/* Announces the step for screen readers, in the words of the head (TaskHead), and on his turn what he wants to say. */}
      <span role="status" className="sr-only">
        {step.mode === 'playing' || yours ? `${asks.verb}. ${stop(asks.line)}` : ''}
        {yours && ` ${yours.cue ?? face(yours).meaning}`}
      </span>
      <div ref={now}>
        {step.mode === 'idle' && (
          <div className="flex justify-center py-4">
            <RoundPlay
              playing={false}
              size="xl"
              variant="ink"
              label={step.at === 0 ? t.start : t.goOn}
              onPlay={() => {
                setTouched(true)
                runFrom(step.at, true)
              }}
            />
          </div>
        )}
        {/* What he wants to get across, free; how it begins is the hint. When the words are his own it's told as a situation. When
            they're given they stand in his bubble, in quotation marks like on a say card: in the middle of the card they read
            like the translation of what they just said. */}
        {yours &&
          (yours.cue ? (
            <Moment text={yours.cue} hint={hint} className={cn('animate-fade', at > 0 && 'mt-5 low:mt-3')} />
          ) : (
            // Held sideways the hint stands beside it: what they said has to stay in sight too.
            <div className={cn('flex flex-col animate-fade low:landscape:flex-row-reverse low:landscape:items-center low:landscape:gap-2', at > 0 && 'mt-4 low:mt-2')}>
              <Bubble by="also" className="px-4 py-3 low:py-2">
                <BubbleLabel>{t.you}</BubbleLabel>
                <div className="text-[24px] font-semibold leading-tight tracking-tight text-balance low:text-[20px]">“{face(yours).meaning}”</div>
              </Bubble>
              <div className="mt-2 flex min-h-12 shrink-0 items-center self-end low:mt-0 low:landscape:self-center">{hint}</div>
            </div>
          ))}
      </div>
      {/* Under the talk: when it goes, nothing of it moves. */}
      {!touched && <FirstTime kind="turn" className="mt-5 low:mt-2" />}
    </div>
  )
}

/**
 * Whatever the length of the talk so far, what he has to do now is in sight, and the page moves no further than that takes. Where it
 * would begin in the middle of a line, that line goes too: cut in half it looks broken. `from`: where the page was.
 */
function bringUp(it: HTMLElement, page: HTMLElement, talk: HTMLElement, from: number) {
  const fade = page.querySelector<HTMLElement>('[data-fade]')?.offsetHeight ?? 0
  const top = topOf(it, page)
  const low = top + it.offsetHeight + fade - page.clientHeight
  const high = top - 4
  // Nothing to do, or something too high for the screen: then its beginning.
  const to = Math.min(Math.max(from, low), high)
  if (to <= 0) return void page.scrollTo(0, 0)
  const above = [...page.querySelectorAll<HTMLElement>('[data-talk] > *, ol > li')].filter((e) => e !== it)
  const ends = above.map((e) => [topOf(e, page), topOf(e, page) + e.offsetHeight]).filter(([start, end]) => start < to && to < end)
  const y = Math.min(high, Math.max(to, ...ends.map(([, end]) => end + 4)))
  const most = page.scrollHeight - page.clientHeight
  if (y > most) talk.style.minHeight = `${talk.offsetHeight + y - most}px`
  page.scrollTo(0, y)
}

/** His line as it's shown, to compare with what he said: a phrase that is open, with its words and both its sounds. */
function MyLine({ line, ref }: { line: DialogueLine; ref: React.Ref<HTMLLIElement> }) {
  const { deck } = useDeck()
  const [{ showKhmerScript }] = useSettings()
  const { face, targetLang } = useFace()
  const { you } = useT('study').dialogue
  const { play } = useT('phrases').list
  const c = useT('common')
  const { target, meaning, script } = face(line)
  return (
    <li ref={ref} className="flex flex-col">
      <Bubble by="you" className="flex min-w-3/5 flex-col gap-2.5 px-3 py-2.5 animate-fade tiny:gap-1.5 tiny:py-1.5">
        {/* Slow stands on a row of its own, and beside the phrase on a phone held sideways. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 tiny:gap-y-1.5">
          <PlayButton src={line.audio} label={play(target)} />
          <div className="min-w-0 flex-1 basis-0">
            <span className="sr-only">{you}</span>
            <button type="button" onClick={() => void playAudio(line.audio)} className="block w-full select-text text-left">
              <Roman r={target} lang={targetLang} size="text-[24px] low:text-[20px]" small="text-[20px] low:text-[18px]" />
            </button>
            {showKhmerScript && script && (
              <div lang="km" className="text-[17px] text-muted">
                {script}
              </div>
            )}
            <div className="text-[15px] leading-snug text-muted khmer:text-[17px] khmer:text-fg">{meaning}</div>
          </div>
          <div className="w-full low:landscape:w-auto">
            <SequenceSlowButton files={[line.audioSlow]} label={`${c.slow} “${target}”`} />
          </div>
        </div>
        <SoundTrouble start files={[line.audio, line.audioSlow]} className="-my-1.5" />
        <WordChips words={chipsOf(deck, line)} spk={line.spk} from={line.noteId} single start />
      </Bubble>
    </li>
  )
}
