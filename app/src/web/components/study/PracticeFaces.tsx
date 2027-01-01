// "Answer them" (decisions/0009): someone says the note to him, and he answers. The cue is the real situation, not the English
// sentence.
import { useContext, useEffect, useId, useMemo, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { noteAudio, type Note, type Reply } from '@shared/content'
import { useAudioTrouble } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { getNote, useDeck } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { BOX, BoxText } from '../BoxRow'
import { Bubble, BubbleLabel } from '../Bubble'
import { NoteText } from '../NoteBack'
import { Phrase, phraseOf, replyOf } from '../Phrase'
import { PhraseTop } from '../PhraseTop'
import { PlayButton, SlowButton } from '../ui/PlayButton'
import { chipsOf, WordPlace, type TappedWord } from '../word/tap'
import { buildSteps, useBuildUp } from './BuildUp'
import { CueLine } from './CardCue'
import { FrontButton } from './FrontButton'
import { Hint } from './Hint'
import { AlsoAnswers } from './OtherWays'
import { CardPhrase, SoundTrouble } from './SoundTrouble'
import { TapHint, YourLine } from './YourLine'

export { FirstTime, Moment } from './YourLine'

/**
 * Reply front: the note plays, said to him, in their bubble on the left, and under it his own is still empty (decisions/0024). One
 * help: what they said, which comes by itself when the sound won't load. Whoever then still doesn't know what to say gets an idea of
 * it in his own language, in the place of his answer. `onHint`: he asked for one of them, so the honest answer is Not yet.
 */
export function ReplyFront({ note, line, onHint }: { note: Note; line?: string; onHint: () => void }) {
  const voice = noteAudio(note, 'reply')
  const files = [voice.audio, voice.slow]
  const { face } = useFace()
  const t = useT('study').faces
  const silent = useAudioTrouble(files) !== null
  const [said, setSaid] = useState<'itself' | 'asked' | null>(null)
  const [idea, setIdea] = useState(false)
  useEffect(() => {
    if (silent) setSaid((s) => s ?? 'itself')
  }, [silent])
  // Its words can be looked up here too, but not in which phrases they are: the answer is often one of them.
  const place = useContext(WordPlace)
  const alone = useMemo(() => place && { ...place, open: (word: TappedWord) => place.open({ ...word, alone: true }) }, [place])
  const theirs = (
    <WordPlace.Provider value={alone}>
      {/* The big buttons above it are its sound. */}
      <Phrase of={{ ...phraseOf(note, 'reply'), audioSlow: undefined }} whose="theirs" size="md" button={false} />
    </WordPlace.Provider>
  )
  return (
    // Turned sideways they stand beside each other: both have to be in sight.
    <div className="flex w-full max-w-md flex-col gap-4 low:gap-2 low:landscape:w-[calc(100vw-5rem)] low:landscape:max-w-3xl low:landscape:flex-row low:landscape:justify-between">
      <div className="flex min-w-0 flex-col">
        {line && <CueLine left className="mb-2 low:text-[15px]">{line}</CueLine>}
        {/* Only the empty space around the two bubbles shows the answer: a tap in one is for what's in it. */}
        <Bubble by="them" onClick={(e) => e.stopPropagation()} className="p-2.5 pr-4 low:p-1.5 low:pr-3">
          <div className="flex items-center gap-3">
            <PlayButton src={voice.audio} size="lg" variant="ink" label={t.playAgain} />
            <SlowButton src={voice.slow} />
          </div>
          <SoundTrouble files={files} className="-mb-1.5 mt-2 low:mt-0" />
          {/* Reserved height, and the button's width stays when its words have come: the bubble only ever grows. */}
          <div className="mt-1.5 grid min-h-13 items-center low:mt-0.5 low:min-h-9 *:col-start-1 *:row-start-1">
            {said === 'asked' ? <Hint className="px-1">{theirs}</Hint> : said && <div className="px-1">{theirs}</div>}
            <div className={cn('justify-self-start', said && 'invisible')}>
              <FrontButton
                onClick={() => {
                  setSaid('asked')
                  onHint()
                }}
                icon={<Lightbulb size={15} />}
              >
                {t.showTheirs}
              </FrontButton>
            </div>
          </div>
        </Bubble>
      </div>
      <YourLine>
        {said && note.reply && (
          idea ? (
            <Hint className="w-full py-1 text-[17px] leading-snug">{face(note.reply).meaning}</Hint>
          ) : (
            <FrontButton
              onClick={() => {
                setIdea(true)
                onHint()
              }}
              // Where there's little room the words need it.
              icon={<Lightbulb size={15} className="low:hidden" />}
            >
              {t.anIdea}
            </FrontButton>
          )
        )}
      </YourLine>
    </div>
  )
}

/** Reply back: the talk goes on. What they said, then one answer, as big as on every card, and others that work. */
export function ReplyBack({ note, reply, showKhmer, buildStrong }: { note: Note; reply: Reply; showKhmer: boolean; buildStrong?: boolean }) {
  const { deck } = useDeck()
  const { faces: t } = useT('study')
  const { aboutTheirs } = useT('phrases').note
  // His answer's own note helps with the answer. What's to know about theirs was on their Listen card.
  const own = deck && reply.noteId ? getNote(deck, reply.noteId) : undefined
  const about = own?.note ? own : note.note ? note : undefined
  return (
    <div className="flex w-full flex-col gap-2.5">
      <Bubble by="them" className="py-1.5 pl-2.5 pr-4">
        <span className="sr-only">{t.theySaid}</span>
        <CardPhrase of={phraseOf(note, 'reply')} whose="theirs" />
      </Bubble>
      <TapHint className="-my-1" />
      <CouldSay note={note} own={own} showKhmer={showKhmer} buildStrong={buildStrong} />
      <AlsoAnswers note={note} />
      {about && (
        <div className={BOX}>
          <BoxText label={about === note ? aboutTheirs : undefined}>
            <NoteText note={about} />
          </BoxText>
        </div>
      )}
    </div>
  )
}

/**
 * "You could say": one right answer, the hero of a reply card's answer side, in his bubble. A phrase like any other (PhraseTop), its
 * words with it, so its sound is where it is on every card. `own`: the phrase it is, to build it up; `buildStrong` points at that:
 * he keeps missing this one.
 */
function CouldSay({ note, own, showKhmer, buildStrong }: { note: Note; own?: Note; showKhmer: boolean; buildStrong?: boolean }) {
  const t = useT('study').faces
  const label = useId()
  const { face } = useFace()
  const { deck } = useDeck()
  const buildUp = useBuildUp(own, { strong: buildStrong, inBubble: true })
  const answer = replyOf(note)!
  const { meaning, script } = face(answer)
  return (
    <Bubble by="you" wide className="flex flex-col gap-1 px-3 pb-4 pt-3 text-center low:pb-3 low:pt-1.5">
      {/* Where there's little height, his answer and its sound need the room. */}
      <div id={label} className="low:sr-only">
        <BubbleLabel>{t.youCouldSay}</BubbleLabel>
      </div>
      <PhraseTop
        drawing={answer.noteId}
        r={answer.r}
        meaning={meaning}
        script={showKhmer && script}
        audio={answer.audio}
        slow={answer.audioSlow}
        label={label}
        trouble={own ? buildSteps(own).map((x) => x.audio) : []}
        words={chipsOf(deck, answer)}
        spk={answer.spk}
        from={answer.noteId}
        under={buildUp.button}
        piece={buildUp.piece}
      />
    </Bubble>
  )
}
