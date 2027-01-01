import { useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Check, ChevronRight } from 'lucide-react'
import type { Dialogue } from '@shared/content'
import { Art } from '../../components/Art'
import { useListPlace } from '../../components/phrases/useListPlace'
import { ConversationEnd } from '../../components/play/ConversationEnd'
import { ConversationFront } from '../../components/play/ConversationFront'
import { soundsOf } from '../../components/play/packClips'
import { PlayGate, Waiting } from '../../components/play/PlayGate'
import { Round } from '../../components/play/Round'
import { useRoundSound } from '../../components/play/useRoundSound'
import { SaidFront, SideHeading } from '../../components/study/SideHeading'
import { taskOf } from '../../components/study/TaskHead'
import type { FrontAction } from '../../components/study/TurnFront'
import { BackScreen } from '../../components/ui/BackScreen'
import { useLeave } from '../../components/ui/useLeave'
import { getNote } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { usePlayData, type PlayData } from '../../lib/play/data'
import { hasPart, partList, saidLines } from '../../lib/play/part'
import { lately, remember } from '../../lib/play/round'
import type { TurnStep } from '../../lib/studySession'

/** Your part: the conversations he has met that have a role for him. */
export default function Part() {
  return (
    <PlayGate game="part" live>
      {(d) => <List {...d} />}
    </PlayGate>
  )
}

function List({ deck, met }: PlayData) {
  const t = useT('play')
  // As it was when the list opened: no row moves under his finger.
  const [used] = useState(() => lately('part'))
  // After a talk the list has another order, and the one that comes next stands on top: his old place in it means nothing then.
  useListPlace(`part ${used.at(-1) ?? ''}`, true, { tab: false })
  const { notPlayed, played } = partList(deck, met, used)
  // The rest, which he hasn't met: each one's own page lets him play it too.
  const all = deck.themes.find((th) => th.id === 'talk')
  return (
    <BackScreen title={t.strip.part} back="/" backLabel={useT('common').back}>
      <Talks title={t.part.notPlayed} talks={notPlayed} />
      <Talks title={t.part.played} talks={played} done />
      {all && (
        <Link to={`/phrases?theme=${all.id}`} className="mb-8 mt-4 flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 py-2.5 transition-colors hover:bg-surface-2 active:bg-surface-2">
          <span aria-hidden>{all.emoji}</span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold">{all.label}</span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
        </Link>
      )}
    </BackScreen>
  )
}

/** One half of the list. `done`: he has played these. */
function Talks({ title, talks, done }: { title: string; talks: Dialogue[]; done?: boolean }) {
  const t = useT('play').part
  const { face } = useFace()
  if (!talks.length) return null
  return (
    <section aria-label={title}>
      <h2 className="px-1 pb-1 pt-4 text-[13px] font-semibold text-muted">{title}</h2>
      <ul>
        {talks.map((n) => (
          <li key={n.id} data-note-id={n.id} className="border-b border-line">
            <Link to={`/play/part/${n.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2 active:bg-surface-2">
              <Art noteId={n.id} className="size-14" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold leading-snug">{face(n).meaning}</span>
                <span className="mt-0.5 block text-[15px] leading-snug text-muted">{t.yourLines(n.lines.filter((l) => l.you).length)}</span>
              </span>
              {done ? <Check size={20} role="img" aria-label={t.played} className="shrink-0 text-good" /> : <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** One conversation, with him in his role. Any that has one: its own page links here too, met or not. */
export function PartOne() {
  const { id = '' } = useParams()
  const data = usePlayData()
  if (!data) return <Waiting />
  const note = getNote(data.deck, id)
  return note && hasPart(note) ? <Play key={id} data={data} note={note} /> : <Navigate to="/play/part" replace />
}

/** `data` and `note` as they were when it opened: a deck arriving meanwhile must not change the lines under him. */
function Play(opened: { data: PlayData; note: Dialogue }) {
  const [{ data, note }] = useState(opened)
  const leave = useLeave('/play/part')
  const t = useT('play')
  const { done } = useT('common')
  /** How often it was started: Again starts it afresh, and Undo from the end opens it at his last turn (`from`). */
  const [take, setTake] = useState<{ n: number; from?: number }>({ n: 1 })
  const [over, setOver] = useState(false)
  const [action, setAction] = useState<FrontAction | null>(null)
  const [turn, setTurn] = useState<TurnStep | null>(null)
  useRoundSound(useMemo(() => soundsOf(data.deck, [{ note, kind: 'turn' }]), [data, note]))
  const onDone = useCallback(() => {
    remember('part', note.id)
    setOver(true)
  }, [note])
  const open = (from?: number) => {
    setTake({ n: take.n + 1, from })
    setTurn(null)
    setAction(null)
    setOver(false)
  }
  const his = saidLines(note, { mode: 'done' })

  if (over)
    return (
      // Done leads to the list, where the next one stands on top, or to the page of the conversation he came from.
      <ConversationEnd
        note={note}
        steps={[his.length, his.length]}
        onClose={leave}
        onUndo={() => open(his.at(-1))}
        actions={[
          { label: done, run: leave },
          { label: t.part.again, run: () => open() },
        ]}
      />
    )
  return (
    <Round
      name={t.strip.part}
      step={take.n}
      done={saidLines(note, turn).length}
      of={his.length}
      onClose={leave}
      onUndo={action?.undo}
      onPlay={action?.play}
      big={action}
      task={taskOf(note, 'turn', turn)}
      flag={turn?.mode === 'model' ? { id: note.id, kind: 'turn' } : null}
      top
    >
      <SideHeading>
        <SaidFront note={note} kind="turn" />
      </SideHeading>
      <ConversationFront key={take.n} deck={data.deck} note={note} from={take.from} onStep={setTurn} onAction={setAction} onDone={onDone} />
    </Round>
  )
}
