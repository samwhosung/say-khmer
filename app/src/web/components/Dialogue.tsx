import { dialogueAudio, situationOf, type Dialogue, type DialogueLine } from '@shared/content'
import { dialogueKey, dialoguePlaying, useDialogueLine } from '../lib/audio'
import { cn } from '../lib/cn'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { SequencePlayButton, SequenceSlowButton } from './ui/PlayButton'
import { Art } from './Art'
import { BOX, BoxText } from './BoxRow'
import { Bubble } from './Bubble'
import { NoteText } from './NoteBack'
import { HeardFront } from './study/CardCue'
import { CardPhrase, SoundTrouble } from './study/SoundTrouble'
import { TapHint } from './study/YourLine'

/** One dot per line; the one playing grows. No text: he's listening. */
function LineDots({ note }: { note: Dialogue }) {
  const line = useDialogueLine(note)
  return (
    <div aria-hidden className="flex h-2 items-center gap-1.5">
      {note.lines.map((_, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all duration-200',
            line === i ? 'w-5 bg-fg' : 'w-1.5',
            line !== i && (line !== null && i < line ? 'bg-fg/45' : 'bg-faint'),
          )}
        />
      ))}
    </div>
  )
}

/** Listen front of a dialogue: hear the whole exchange, work out what's going on. `line`: who and where. */
export function DialogueFront({ note, line }: { note: Dialogue; line?: string }) {
  const t = useT('study').dialogue
  return (
    <HeardFront
      line={line}
      play={<SequencePlayButton files={dialogueAudio(note)} seqKey={dialogueKey(note)} size="xl" variant="ink" label={t.playAll} />}
      trouble={<SoundTrouble files={[...dialogueAudio(note), ...dialogueAudio(note, true)]} />}
      shown={<LineDots note={note} />}
    >
      <SequenceSlowButton files={dialogueAudio(note, true)} seqKey={dialogueKey(note, true)} />
    </HeardFront>
  )
}

/** One line of the transcript, a bubble on the side of whoever says it: a phrase like any other, in that person's voice. */
function Line({ note, line, playing }: { note: Dialogue; line: DialogueLine; playing: boolean }) {
  return (
    <li className="flex flex-col">
      <Bubble by={line.you ? 'you' : 'them'} className="min-w-3/5 px-3 py-2">
        <CardPhrase
          of={line}
          whose={line.you ? 'his' : 'theirs'}
          size="md"
          // While the whole conversation plays he can read along: the words open, and it goes on.
          quiet={() => dialoguePlaying(note)}
          lead={<div className={cn('text-[11px] font-semibold uppercase tracking-wider transition-colors', playing ? 'text-accent' : 'text-muted')}>{line.who}</div>}
        />
      </Bubble>
    </li>
  )
}

/**
 * A dialogue's answer side, also its phrase page: who and where, as on the front, its title and what happened, play all, then the
 * transcript, a chat: one bubble per line.
 */
export function DialogueBack({
  note,
  link = false,
  played = false,
  className,
}: {
  note: Dialogue
  /** On the phrase page, where the button under it has to stay close. */
  link?: boolean
  /** He has just been in it: who, where and what it's called stood over it all the time, so the talk itself comes into sight sooner. */
  played?: boolean
  className?: string
}) {
  const playing = useDialogueLine(note)
  const { face } = useFace()
  const t = useT('study').dialogue
  const situation = !played && situationOf(note)
  return (
    <div className={cn('flex flex-col items-center gap-4 tiny:gap-2.5', link && 'low:gap-2.5', className)}>
      {situation && (
        <p data-cue className="text-center text-[14px] leading-snug text-muted text-balance">
          {situation}
        </p>
      )}
      {/* With very big phone text its first line has to be in sight. */}
      <Art noteId={note.id} className={cn('-mb-1 size-16 low:hidden', played && 'short:hidden')} />
      <div className={cn('flex flex-col items-center gap-4 tiny:gap-2.5', link && 'low:gap-2.5', played && 'low:landscape:flex-row low:landscape:gap-6')}>
        <div className="flex flex-col items-center gap-1 text-center text-balance">
          {/* What happened is what the front asked. Its title only gives it a name. */}
          {!(played && note.gist) && <div className={note.gist ? 'text-[15px] leading-snug text-muted' : 'text-[24px] font-semibold leading-snug low:text-[20px]'}>{face(note).meaning}</div>}
          {note.gist && <p className="text-[19px] font-semibold leading-snug low:text-[17px]">{note.gist}</p>}
        </div>
        <div className={cn('flex flex-wrap items-center justify-center gap-3', played && 'low:landscape:shrink-0 low:landscape:flex-nowrap')}>
          <SequencePlayButton files={dialogueAudio(note)} seqKey={dialogueKey(note)} size="lg" variant="ink" label={t.playAll} />
          <SequenceSlowButton files={dialogueAudio(note, true)} seqKey={dialogueKey(note, true)} />
        </div>
      </div>
      <TapHint className="-mb-1.5" />
      <ol aria-label={t.transcript} className="flex w-full flex-col gap-2.5 text-left">
        {note.lines.map((l, i) => (
          <Line key={i} note={note} line={l} playing={playing === i} />
        ))}
      </ol>
      {note.note && (
        <div className={BOX}>
          <BoxText>
            <NoteText note={note} />
          </BoxText>
        </div>
      )}
    </div>
  )
}
