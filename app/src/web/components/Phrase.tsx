import { useContext, useId, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { noteAudio, ownVoice, type CardKind, type Note, type WordChip } from '@shared/content'
import { APP_COURSE } from '../lib/app'
import { playAudio, playSequence } from '../lib/audio'
import { cn } from '../lib/cn'
import { deckStore, useDeck } from '../lib/content'
import { langOf, useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { Roman } from './RomanText'
import { PlayButton, SequencePlayButton, SlowButton, TAP_44 } from './ui/PlayButton'
import { chipsOf, useOpens, useScrollTo, WordPlace } from './word/tap'
import { ON_GRAY, WordChips } from './WordChips'

/** A phrase to hear and to open, wherever it comes from: a note, an answer, a line of a conversation, a price. */
export interface PhraseOf {
  km: string
  r: string
  en: string
  audio?: string
  audioSlow?: string
  words?: WordChip[]
  /** The phrase it is, for "Open this phrase". */
  noteId?: string
  /** Whose voice says it, where that isn't the learner's own: its words are heard in the same one. */
  spk?: 'f' | 'm'
}

/** Somebody else's line, or the learner's own. */
export type Whose = 'theirs' | 'his'

/** A note as it's heard on one side of its card. */
export function phraseOf(note: Note, side: CardKind): PhraseOf {
  const { audio, slow } = noteAudio(note, side)
  return { km: note.km, r: note.r, en: note.en, audio, audioSlow: slow, words: note.words, noteId: note.id, spk: speaker(note, audio) }
}

/** The answer to a note: the learner's, or the other person's (`reply.by`). */
export function replyOf(note: Note): PhraseOf | null {
  const reply = note.reply
  if (!reply) return null
  const { km, r, en, audio, audioSlow, words, noteId } = reply
  return { km, r, en, audio, audioSlow, words, noteId, spk: APP_COURSE === 'en' ? otherThan(note.spk) : reply.by === 'them' ? 'f' : undefined }
}

const otherThan = (voice: 'f' | 'm') => (voice === 'f' ? 'm' : 'f')

/** Who says this recording of a note. The deck has the learner's own beside the other one only where they differ. */
function speaker(note: Note, audio: string): 'f' | 'm' | undefined {
  const two = !!note.sayAudio && note.sayAudio !== note.audio
  // Say English has no "own" voice: a note is said by `spk`, and by the other one when it's the learner's turn.
  if (APP_COURSE === 'en') return two && audio === note.sayAudio ? otherThan(note.spk) : note.spk
  if (!note.sayAudio) return note.spk
  return two && audio === note.audio ? otherThan(ownVoice(deckStore.get().deck ?? {})) : undefined
}

/** `sm`: under or beside something bigger. `md`: a line of a talk. With the size a long one gets instead. */
const SIZE = { sm: ['text-[17px]', 'text-[16px]'], md: ['text-[19px] low:text-[17px]', 'text-[17px]'] } as const

interface PhraseProps {
  of: PhraseOf
  whose: Whose
  size?: 'sm' | 'md'
  lead?: ReactNode
  after?: string
  quiet?: () => boolean
  button?: boolean
  trouble?: ReactNode
  written?: boolean
}

/**
 * A phrase that stands with its meaning, the same everywhere (decisions/0026): a tap plays it, and its words open right under it; a tap
 * on a word opens that word (WordHost). A second tap closes it again. `lead`: what stands over it, in its bubble. `after`: a clip heard
 * right before it, the line it answers. `quiet`: asked at the tap, whether something else is playing that it mustn't cut off. `button`:
 * false where a bigger play button of its own stands over it. `trouble`: right under that button, when its sound won't load.
 * `written`: its script stands under its meaning even while it's closed, and whatever Settings say: it's what gets copied.
 */
export function Phrase({ of, whose, size = 'sm', lead, after, quiet, button = true, trouble, written }: PhraseProps) {
  const { deck } = useDeck()
  const { face, course, targetLang } = useFace()
  const [settings] = useSettings()
  const place = useContext(WordPlace)
  const t = useT('phrases').list
  const { openPhrase } = useT('study').dialogue
  const { target, meaning, script } = face(of)
  const { audio, audioSlow } = of
  const chips = chipsOf(deck, of)
  const key = useId()
  // With the phrase itself: the same place on the screen with another one in it starts closed.
  const { open, tap } = useOpens(chips.length ? `${key} ${of.r}` : null, () => {
    if (!audio || quiet?.()) return
    void (after ? playSequence([after, audio]) : playAudio(audio))
  })
  const box = useRef<HTMLDivElement>(null)
  useScrollTo(box, open)
  const play = { size: 'sm', variant: whose === 'theirs' ? 'ink' : 'accent', label: t.play(target) } as const
  return (
    <div ref={box} className="w-full scroll-my-7 text-left">
      <div className="flex items-center gap-3">
        {button && audio && (after ? <SequencePlayButton files={[after, audio]} {...play} /> : <PlayButton src={audio} {...play} />)}
        <div className="min-w-0 flex-1">
          {lead}
          <button
            type="button"
            lang={targetLang}
            // Read out as the phrase it is, in its own language, and not as one long name with its meaning.
            aria-labelledby={`${key}r`}
            aria-describedby={`${key}m`}
            aria-expanded={chips.length ? open : undefined}
            onClick={tap}
            className="flex min-h-11 w-full select-text flex-col justify-center text-left"
          >
            <span id={`${key}r`} className="block">
              <Roman r={target} size={SIZE[size][0]} small={SIZE[size][1]} dotted={chips.length > 0} />
            </span>
            <span id={`${key}m`} lang={langOf(course)} className="block text-[15px] leading-snug text-muted [font-family:inherit] khmer:text-[17px] khmer:text-fg">
              {meaning}
            </span>
          </button>
          {written && script && (
            <p lang="km" className="select-text text-[17px] leading-relaxed text-muted">
              {script}
            </p>
          )}
        </div>
      </div>
      {trouble}
      {open && (
        <div className={cn(ON_GRAY, 'flex flex-col items-start gap-2.5 pb-1 pt-2 animate-fade')}>
          {settings.showKhmerScript && script && !written && (
            <span lang="km" className="text-[16px] text-muted">
              {script}
            </span>
          )}
          <WordChips words={chips} spk={of.spk} from={of.noteId} single start />
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {audioSlow && <SlowButton src={audioSlow} />}
            {place?.leaves && of.noteId && (
              <Link to={`/phrases/${of.noteId}`} onClick={(e) => e.stopPropagation()} className={cn(TAP_44, 'inline-flex h-9 items-center rounded-full bg-surface-2 px-3.5 text-[14px] font-medium text-muted hover:text-fg')}>
                {openPhrase}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
