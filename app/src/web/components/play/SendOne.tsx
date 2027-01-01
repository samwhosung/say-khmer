import { useEffect, useState } from 'react'
import type { Note } from '@shared/content'
import { stopAudio } from '../../lib/audio'
import { useDeck } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { freshFirst, lately, newSeed, remember, seeded } from '../../lib/play/round'
import { Art } from '../Art'
import { CopyButton } from '../phrases/CopyButton'
import { phraseOf } from '../Phrase'
import { CardPhrase } from '../study/SoundTrouble'
import { Button } from '../ui/Button'
import { chipsOf } from '../word/tap'

/**
 * A set of lines to text someone: one at a time, to copy into the chat, and to hear and open like every phrase. The ones that
 * haven't come up lately first. It plays only when he asks: they may be sitting next to him.
 */
export function SendOne({ notes }: { notes: Note[] }) {
  const [order] = useState(() => freshFirst(notes, lately('packs'), seeded(newSeed())))
  const [at, setAt] = useState(0)
  const note = order[at % order.length]
  const { deck } = useDeck()
  const { face } = useFace()
  const t = useT('play').packs
  const { target, script } = face(note)
  const phrase = phraseOf(note, 'say')
  useEffect(() => remember('packs', note.id), [note])
  const next = () => {
    stopAudio() // or he'd hear this line under the next one
    setAt(at + 1)
  }
  return (
    <section className="flex w-full flex-col rounded-card border border-line bg-surface p-4">
      {/* As tall for a short line as for a long one, so the buttons stay where they are. */}
      <div key={note.id} aria-live="polite" className="flex min-h-64 flex-col items-center justify-center gap-3 animate-fade">
        <Art noteId={note.id} className="size-36 short:size-28" />
        {/* The script is what gets copied, so it's always there, and not once more when the phrase opens. */}
        <CardPhrase of={{ ...phrase, words: chipsOf(deck, phrase), km: script ? '' : phrase.km }} whose="his" size="md" />
        {script && (
          <p lang="km" className="w-full pl-12 text-left text-[17px] leading-relaxed text-muted">
            {script}
          </p>
        )}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <CopyButton key={note.id} text={script ?? target} variant="primary" size="lg" className="!px-4" />
        <Button variant="secondary" size="lg" onClick={next}>
          {t.another}
        </Button>
      </div>
    </section>
  )
}
