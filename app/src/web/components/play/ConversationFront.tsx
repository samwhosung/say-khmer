import { cueFor, type Deck, type Dialogue } from '@shared/content'
import { getNote } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useSettings } from '../../lib/settings'
import type { TurnStep } from '../../lib/studySession'
import { CueLine } from '../study/CardCue'
import { TurnFront, type FrontAction } from '../study/TurnFront'

/**
 * A conversation with him in his role: who and where and what it's called, as on its answer side, and under that the talk, which grows
 * down from there. It fills the screen, so nothing of it stands in the middle and moves as it grows. No drawing: it would show what
 * they say (decisions/0011). `onStep`: how far it is, for the head (taskOf). `from`: it opens at this line of his.
 */
export function ConversationFront({
  deck,
  note,
  from,
  onStep,
  onAction,
  onDone,
}: {
  deck: Deck
  note: Dialogue
  from?: number
  onStep: (step: TurnStep) => void
  onAction: (a: FrontAction | null) => void
  onDone: () => void
}) {
  const [{ autoplay }] = useSettings()
  const { face } = useFace()
  const line = cueFor(note, 'turn', (id) => getNote(deck, id))?.line
  return (
    <div className="flex w-full flex-1 flex-col items-center">
      <div data-talk className="mb-4 flex flex-col items-center gap-1 text-center text-balance tiny:mb-2 tiny:gap-0">
        {line && <CueLine compact>{line}</CueLine>}
        <p className="text-[19px] font-semibold leading-snug low:text-[16px]">{face(note).meaning}</p>
      </div>
      <TurnFront note={note} autoplay={autoplay} from={from} onStep={onStep} onAction={onAction} onDone={onDone} />
    </div>
  )
}
