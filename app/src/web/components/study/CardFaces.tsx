import { useEffect, useRef, useState } from 'react'
import { Lightbulb, Type } from 'lucide-react'
import { isDialogue, noteAudio, type CardKind, type Note } from '@shared/content'
import { useArt } from '../../lib/art'
import { asideOf } from '../../lib/aside'
import { playAudio, useAudioTrouble } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { isTricky, type CardState } from '../../lib/scheduler'
import { useSettings } from '../../lib/settings'
import { Art } from '../Art'
import { DialogueBack } from '../Dialogue'
import { NoteBack } from '../NoteBack'
import { useRoomFor } from '../PhraseTop'
import { Roman } from '../RomanText'
import { PlayButton, SlowButton } from '../ui/PlayButton'
import { HeardFront } from './CardCue'
import { FrontButton } from './FrontButton'
import { Hint } from './Hint'
import { ReplyBack } from './PracticeFaces'
import { SoundTrouble } from './SoundTrouble'

/** This phrase keeps slipping. */
const useTricky = (state: CardState | undefined) => {
  const [settings] = useSettings()
  return !!state && isTricky(state, settings)
}

/**
 * Listen front: the voice, and nothing else that's big (what to do is in the head, TaskHead). Spelling is optional help, and a tap on
 * it plays the phrase again. When the sound won't load it comes by itself. `line`: who and where, where the screen
 * doesn't show it itself. `steady`: alone on the screen (HeardFront).
 */
export function ListenFront({ note, line, spellingShown, steady = false }: { note: Note; line?: string; spellingShown: boolean; steady?: boolean }) {
  const voice = noteAudio(note, 'listen')
  const files = [voice.audio, voice.slow]
  const { targetLang } = useFace()
  const t = useT('study').faces
  const silent = useAudioTrouble(files) !== null
  const [spelled, setSpelled] = useState<'itself' | 'asked' | null>(spellingShown ? 'itself' : null)
  useEffect(() => {
    if (silent) setSpelled((s) => s ?? 'itself')
  }, [silent])
  const spelling = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation() // only the big button and the empty space show the answer
        void playAudio(voice.audio)
      }}
      className="min-h-9 select-text px-2 low:py-1.5"
    >
      <Roman r={note.r} lang={targetLang} size="text-[24px] low:text-[20px]" small="text-[24px] tiny:text-[20px] low:text-[18px]" />
    </button>
  )
  return (
    <HeardFront
      line={line}
      steady={steady}
      play={<PlayButton src={voice.audio} size="xl" variant="ink" label={t.playAgain} />}
      trouble={<SoundTrouble files={files} />}
      // The button stands where the spelling comes, so the second tap of a double tap only plays it.
      shown={
        spelled === 'asked' ? (
          <Hint>{spelling}</Hint>
        ) : spelled ? (
          spelling
        ) : (
          <FrontButton onClick={() => setSpelled('asked')} icon={<Type size={15} />}>
            {t.showSpelling}
          </FrontButton>
        )
      }
    >
      <SlowButton src={voice.slow} />
    </HeardFront>
  )
}

/**
 * Say front: the drawing, and in quotation marks what to say, only that: what's about it stands under it, small (lib/aside.ts). On a
 * tricky phrase its first word is free: it is often all he needs to get going. `asked`: a question stands above it. On a phone held
 * sideways the drawing then leaves, and wherever else the sentence wouldn't be in sight.
 */
export function SayFront({ note, state, asked }: { note: Note; state?: CardState; asked?: boolean }) {
  const { face, targetLang } = useFace()
  const t = useT('study').faces
  const [first, ...rest] = note.r.split(' ')
  const canHint = useTricky(state) && rest.length > 0 // one word would be the whole answer
  const [hinted, setHinted] = useState(false)
  const { say, or, about } = asideOf(face(note).meaning)
  const { svg } = useArt(note.id)
  const art = useRef<SVGSVGElement>(null)
  const words = useRef<HTMLDivElement>(null)
  useRoomFor(art, words, svg)
  return (
    <div className="flex flex-col items-center text-center">
      <Art ref={art} noteId={note.id} className={cn('mb-4 size-36 short:mb-3 short:size-28 tiny:size-20 low:mb-2 low:size-15', asked && 'low:landscape:hidden')} />
      <div ref={words}>
        <div className="text-[30px] font-semibold leading-tight tracking-tight text-balance before:content-['“'] after:content-['”'] short:text-[26px] low:text-[22px]">{say}</div>
        {or && <p className="mt-1.5 text-[17px] leading-snug text-muted text-balance low:mt-0.5 low:text-[15px]">{t.or(or)}</p>}
        {about && <p className="mt-1.5 text-[15px] leading-snug text-muted text-balance low:mt-0.5">{about}</p>}
      </div>
      {canHint && (
        <div className="mt-3 flex h-11 items-center">
          {hinted ? (
            <Hint>
              <Roman r={`${first} …`} lang={targetLang} size="text-[22px]" />
            </Hint>
          ) : (
            <FrontButton onClick={() => setHinted(true)} icon={<Lightbulb size={15} />}>
              {t.firstWord}
            </FrontButton>
          )}
        </div>
      )}
    </div>
  )
}

/** The answer side of a study card. `look`: a first look at a new phrase, which he is to say after the voice. */
export function CardBack({ note, kind, look, state, showKhmer }: { note: Note; kind: CardKind; look?: boolean; state: CardState; showKhmer: boolean }) {
  const tricky = useTricky(state)
  const buildStrong = tricky || state.history.at(-1)?.rating === 1
  return (
    <div className="w-full animate-rise">
      {isDialogue(note) ? (
        <DialogueBack note={note} />
      ) : kind === 'reply' && note.reply ? (
        <ReplyBack note={note} reply={note.reply} showKhmer={showKhmer} buildStrong={buildStrong} />
      ) : (
        <NoteBack
          note={note}
          side={kind}
          // Every first look has the same order: what it means, then how it goes.
          meaningFirst={kind === 'listen' || look}
          about={look || undefined}
          // What else would be right is for whoever has just said something.
          asked={kind === 'say' && !look}
          buildStrong={buildStrong}
          // What only others say is theirs from the first look on, as on its page.
          theirs={note.dir === 'L' || (kind === 'listen' && !look)}
          showKhmer={showKhmer}
        />
      )}
    </div>
  )
}
