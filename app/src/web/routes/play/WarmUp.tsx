import { useEffect, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { cardId, cueFor, isDialogue, noteAudio, type Deck, type Dialogue, type Pack } from '@shared/content'
import { DialogueBack, DialogueFront } from '../../components/Dialogue'
import { HearRow } from '../../components/HearRow'
import { ConversationFront } from '../../components/play/ConversationFront'
import { soundsOf } from '../../components/play/packClips'
import { PlayGate } from '../../components/play/PlayGate'
import { Round, useTwoAnswers } from '../../components/play/Round'
import { RoundEnd } from '../../components/play/RoundEnd'
import { useEndActions, useProgress, useRounds } from '../../components/play/useRounds'
import { useRoundSound } from '../../components/play/useRoundSound'
import { CardCue } from '../../components/study/CardCue'
import { CardBack, ListenFront, SayFront } from '../../components/study/CardFaces'
import { endPhrase } from '../../components/study/endPicks'
import { ReplyFront } from '../../components/study/PracticeFaces'
import { SaidBack, SaidFront, SideHeading } from '../../components/study/SideHeading'
import { taskOf } from '../../components/study/TaskHead'
import type { FrontAction } from '../../components/study/TurnFront'
import { FirstTime } from '../../components/study/YourLine'
import { useLeave } from '../../components/ui/useLeave'
import { dialoguePlaying, playAudio, playDialogue, stopAudio } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { getNote } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import type { Met } from '../../lib/play/met'
import { askedIn, canWarmUp, dealWarmUp, findPack, warmedUp, type WarmUpStep } from '../../lib/play/packs'
import { saidLines } from '../../lib/play/part'
import { lately, remember } from '../../lib/play/round'
import { useStudyData, type CardState } from '../../lib/scheduler'
import { useSettings } from '../../lib/settings'
import type { TurnStep } from '../../lib/studySession'

/**
 * Warm up: a few minutes with a set before he heads out, in the order the evening goes. The cards are those of study, and which one a
 * phrase gets is dealt in lib/play/packs.ts. Nothing of it is a review.
 */
export default function WarmUp() {
  const { id } = useParams()
  return (
    <PlayGate game="packs">
      {({ deck, met }) => {
        const pack = findPack(deck, id)
        return pack && canWarmUp(deck, pack, met) ? <Rounds key={pack.id} deck={deck} pack={pack} met={met} /> : <Navigate to={pack ? `/packs/${pack.id}` : '/packs'} replace />
      }}
    </PlayGate>
  )
}

function Rounds({ deck, pack, met }: { deck: Deck; pack: Pack; met: Met }) {
  const { items, n, again, only } = useRounds('asked', (asked, rng) => dealWarmUp(deck, pack, met, { asked, shown: lately('shown') }, rng))
  return <Play key={n} deck={deck} pack={pack} steps={items} onAgain={again} onOnly={only} />
}

/** What a side plays by itself, and on r and s. Null on the front of a line he is to say: it would give it away. */
function clipOf({ note, as, kind }: WarmUpStep, back: boolean): { audio: string; slow?: string } | null {
  if (back && kind === 'reply' && note.reply?.audio) return { audio: note.reply.audio, slow: note.reply.audioSlow }
  return !back && as === 'say' ? null : noteAudio(note, kind)
}

function playSide(step: WarmUpStep, back: boolean, slow = false): void {
  if (isDialogue(step.note)) {
    // His part in one has its own sound, line by line (TurnFront).
    if (back || step.as !== 'part') void playDialogue(step.note, slow)
    return
  }
  const clip = clipOf(step, back)
  if (clip) void playAudio((slow && clip.slow) || clip.audio)
}

interface PlayProps {
  deck: Deck
  pack: Pack
  steps: WarmUpStep[]
  onAgain: () => void
  onOnly: (steps: WarmUpStep[]) => void
}

function Play({ deck, pack, steps, onAgain, onOnly }: PlayProps) {
  const t = useT('play')
  const { show } = useT('cards')
  const { firstLook } = useT('study')
  const { face } = useFace()
  const [{ autoplay }] = useSettings()
  // As they were when it opened, like all of a round: what he keeps missing in study has its help here too.
  const [states] = useState(useStudyData()?.states)
  const leave = useLeave(`/packs/${pack.id}`)
  const { at, item: step, right, asked, had, missed, answer, pass, undo } = useProgress('asked', steps, (s) => (s.as === 'look' || isDialogue(s.note) ? null : askedIn(pack, s.note)))
  /** The one whose answer shows. */
  const [turned, setTurned] = useState<number | null>(null)
  /** Where he looked at a help. It was a help also after Undo. */
  const [helped, setHelped] = useState<readonly number[]>([])
  /** What the big button does in a conversation with a part for him, which goes line by line, and how far it is. */
  const [turn, setTurn] = useState<FrontAction | null>(null)
  const [turnStep, setTurnStep] = useState<TurnStep | null>(null)
  /** The line of his that the talk opens at: he came back from its end. */
  const [from, setFrom] = useState<number>()
  const look = step?.as === 'look'
  const shown = turned === at
  /** In a talk Undo, the keys and the flag go line by line, as in Your part. */
  const inTalk = step?.as === 'part' && !shown
  const back = shown || look

  useRoundSound(useMemo(() => soundsOf(deck, steps), [deck, steps]))
  // What is said to him plays as it comes up, and a new phrase too, unless he turned that off.
  useEffect(() => {
    if (step?.as === 'part') return
    if (step && autoplay && (step.as !== 'say' || isDialogue(step.note))) playSide(step, step.as === 'look')
    else stopAudio()
    // Only when the card changes.
  }, [step])
  // Today goes on offering this set until he has been through a round of it.
  const over = !step
  useEffect(() => void (over && remember('packs', warmedUp(pack))), [over, pack])

  const answers = useTwoAnswers(
    (ok) => {
      setTurned(null)
      answer(ok)
    },
    { own: step?.kind === 'reply', helped: helped.includes(at) },
  )
  const takeBack =
    undo &&
    (() => {
      setTurned(null)
      setTurn(null)
      setTurnStep(null)
      setFrom(undefined)
      undo()
    })
  /** From the end of a talk: his last turn again. */
  const backInTalk = () => {
    setFrom(saidLines(step!.note as Dialogue, { mode: 'done' }).at(-1))
    setTurnStep(null)
    setTurned(null)
  }
  const end = useEndActions(onAgain, { missed: missed.length, only: () => onOnly(missed), up: `/packs/${pack.id}` })

  if (!step) {
    // "Go use one": lines of his own that he had, the last two, still in his ear.
    const his = had.filter((s) => s.as === 'say').flatMap(({ note }) => endPhrase(note, 'say') ?? [])
    const score = t.round.score(right, asked)
    return (
      <RoundEnd
        title={his.length ? t.packs.useOne : score}
        sub={his.length ? score : undefined}
        missed={missed.flatMap(({ note, kind }) => endPhrase(note, kind) ?? endPhrase(note, 'listen') ?? [])}
        actions={end}
        onUndo={takeBack}
      >
        {his.length > 0 && (
          <div className="mt-4 w-full short:mt-2">
            {his.slice(-2).map((p) => (
              <HearRow key={p.r} phrase={p} />
            ))}
          </div>
        )}
      </RoundEnd>
    )
  }

  const { note, as, kind } = step
  const talk = isDialogue(note)
  const reveal = () => {
    setTurned(at)
    // A conversation already playing carries on, now with its lines to read.
    if (autoplay && !(talk && dialoguePlaying(note))) playSide(step, true)
  }
  const next = () => {
    if (look) remember('shown', note.id)
    setTurned(null)
    pass({ undo: look })
  }
  // A conversation isn't one thing he had or didn't: after it nothing is asked.
  const task = look ? 'look' : talk && shown ? null : taskOf(note, kind, turnStep)
  const front = task && task in show ? show[task as keyof typeof show] : ''
  return (
    <Round
      name={t.packs.warmUp}
      step={at}
      done={at}
      of={steps.length}
      onClose={leave}
      onUndo={step.as === 'part' ? (shown ? backInTalk : (turn?.undo ?? takeBack)) : takeBack}
      onPlay={inTalk ? turn?.play : (slow) => playSide(step, back, slow)}
      task={task}
      tone="theirs"
      heard={look && note.dir === 'L'}
      answered={shown}
      big={look ? { label: firstLook.next, run: next } : talk && shown ? { label: t.round.next, run: next } : as === 'part' ? turn : { label: front, run: reveal }}
      onTap={back || as === 'part' ? undefined : reveal}
      answers={shown && !talk ? answers : null}
      flag={back || (inTalk && turnStep?.mode === 'model') ? { id: note.id, kind } : null}
      top={inTalk}
    >
      <SideHeading key={shown ? 'back' : 'front'}>
        {/* After a conversation nothing is asked, so its heading only says what it was. */}
        {talk && shown ? face(note).meaning : back ? <SaidBack note={note} kind={kind} look={look && 'look'} /> : <SaidFront note={note} kind={kind} />}
      </SideHeading>
      {as === 'part' && talk && !shown ? (
        <ConversationFront key={from} deck={deck} note={note} from={from} onStep={setTurnStep} onAction={setTurn} onDone={() => setTurned(at)} />
      ) : (
        <Card deck={deck} step={step} back={back} state={states?.get(cardId(note.id, kind))} onHint={() => setHelped([...helped, at])} />
      )}
    </Round>
  )
}

/** Never answered. */
const NO_STATE = { history: [], introducedAt: null } as unknown as CardState

interface SideProps {
  deck: Deck
  step: WarmUpStep
  state?: CardState
}

/** One side of a card, laid out as on the study screen (routes/Study.tsx): who and where on top, then its face. */
function Card({ back, onHint, ...side }: SideProps & { back: boolean; onHint: () => void }) {
  return back ? <Answer {...side} /> : <Question {...side} onHint={onHint} />
}

function Question({ deck, step: { note, kind }, state, onHint }: SideProps & { onHint: () => void }) {
  const [{ showRomanizationOnListen }] = useSettings()
  const cue = cueFor(note, kind, (id) => getNote(deck, id))
  const reply = kind === 'reply'
  return (
    <>
      {reply && <FirstTime kind="reply" className="mb-2" />}
      <div className={cn('flex w-full flex-1 flex-col items-center pb-4 low:landscape:pb-0', reply ? 'pt-[10vh] tiny:pt-2' : 'justify-center pt-2 low:landscape:pt-0')}>
        {isDialogue(note) ? (
          <DialogueFront note={note} line={cue?.line} />
        ) : reply ? (
          <ReplyFront note={note} line={cue?.line} onHint={onHint} />
        ) : kind === 'listen' ? (
          <ListenFront note={note} line={cue?.line} spellingShown={showRomanizationOnListen} steady />
        ) : (
          <>
            {cue && <CardCue cue={cue} className="mb-6 tiny:mb-4 low:mb-2" />}
            <SayFront note={note} state={state} asked={!!cue?.said} />
          </>
        )}
      </div>
    </>
  )
}

function Answer({ deck, step: { note, as, kind, keepsAnswer }, state = NO_STATE }: SideProps) {
  const [{ showKhmerScript }] = useSettings()
  const look = as === 'look'
  const reply = kind === 'reply'
  if (as === 'part' && isDialogue(note))
    return (
      <div className="w-full animate-rise">
        <DialogueBack note={note} played />
      </div>
    )
  // A conversation's stands with its title, and a new phrase's with the rest about it.
  const line = !look && !isDialogue(note) && cueFor(note, kind, (id) => getNote(deck, id))?.line
  return (
    <div className="w-full">
      {line && <CardCue cue={{ line }} compact left={reply} className={reply ? 'mb-2 low:hidden' : 'mb-4 low:mb-2'} />}
      {/* What he is about to be asked for isn't read out to him a minute before. */}
      <CardBack note={keepsAnswer ? { ...note, reply: undefined } : note} kind={kind} look={look} state={state} showKhmer={showKhmerScript} />
    </div>
  )
}
