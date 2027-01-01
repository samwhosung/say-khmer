import { useArt, useDrawings } from '../lib/art'
import { cn } from '../lib/cn'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { Art } from './Art'
import { Phrase } from './Phrase'
import { phraseKey, type EndPhrase } from './study/endPicks'

/**
 * A phrase with its drawing, to hear and to open. `indent` keeps the drawing's place when it has none. The line it answers stands
 * small above it, and is heard first.
 */
export function HearRow({ phrase, big, indent }: { phrase: EndPhrase; big?: boolean; indent?: boolean }) {
  const { svg } = useArt(phrase.noteId ?? '')
  const { targetLang } = useFace()
  const { to } = phrase
  return (
    // Very big phone text leaves a narrow row: its room goes to the words.
    <div className={cn('flex w-full items-start gap-3 rounded-2xl px-3 max-[259px]:gap-2 max-[259px]:px-1', big ? 'py-2' : 'py-1.5')}>
      {phrase.noteId && svg ? <Art noteId={phrase.noteId} className={big ? 'size-16 short:size-14' : 'size-11 max-[259px]:hidden'} /> : indent && <span aria-hidden className="size-11 shrink-0 max-[259px]:hidden" />}
      <div className={cn('min-w-0 flex-1', big && 'self-center')}>
        <Phrase
          of={phrase}
          whose={phrase.whose ?? 'his'}
          size={big ? 'md' : 'sm'}
          after={to?.audio}
          lead={
            to && (
              <span className="block text-[13px] leading-snug text-muted">
                <span lang={targetLang}>{to.r}</span>
                {to.as && ` ${to.as}`}
              </span>
            )
          }
        />
      </div>
    </div>
  )
}

/** Phrases to hear once more, under a small heading: what he missed. `tight`: on which phones there's room for two only, next to what follows. */
export function OnceMore({ phrases, tight, className }: { phrases: EndPhrase[]; tight?: string | false; className?: string }) {
  const t = useT('study').end
  const svg = useDrawings()
  if (!phrases.length) return null
  const drawings = phrases.some((p) => p.noteId && svg[p.noteId])
  return (
    <section aria-labelledby="once-more" className={cn('w-full', className)}>
      <h2 id="once-more" className="mb-1 px-3 max-[259px]:px-1 text-left text-[13px] font-semibold text-muted">
        {t.onceMore}
      </h2>
      <ul>
        {phrases.map((p, i) => (
          <li key={phraseKey(p)} className={cn(i > 1 && tight)}>
            <HearRow phrase={p} indent={drawings} />
          </li>
        ))}
      </ul>
    </section>
  )
}
