import { useEffect, useState } from 'react'
import type { Note } from '@shared/content'
import { stopAudio } from '../../lib/audio'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { freshFirst, lately, newSeed, remember, seeded } from '../../lib/play/round'
import { Art } from '../Art'
import { CopyButton } from '../phrases/CopyButton'
import { phraseOf } from '../Phrase'
import { CardPhrase } from '../study/SoundTrouble'
import { Button } from '../ui/Button'

/**
 * A set of lines to text someone: one at a time, to copy into the chat, and to hear and open like every phrase. The ones that
 * haven't come up lately first. It plays only when he asks: they may be sitting next to him.
 */
export function SendOne({ notes }: { notes: Note[] }) {
  const [order] = useState(() => freshFirst(notes, lately('packs'), seeded(newSeed())))
  const [at, setAt] = useState(0)
  const note = order[at % order.length]
  const { face } = useFace()
  const t = useT('play').packs
  const { target, script } = face(note)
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
        {/* The script is what gets copied. */}
        <CardPhrase of={phraseOf(note, 'say')} whose="his" size="md" written />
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
