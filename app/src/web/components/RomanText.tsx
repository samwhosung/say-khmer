import { Fragment, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Volume2 } from 'lucide-react'
import type { Segment, WordChip } from '@shared/content'
import { playAudio, useAudio } from '../lib/audio'
import { cn } from '../lib/cn'
import { useDeck } from '../lib/content'
import { useT } from '../lib/i18n'
import { chipsOf, endsSelection, useOpens, useScrollTo, WordPlace } from './word/tap'
import { WordChips } from './WordChips'

/**
 * The sign of a phrase that opens: a dotted line under each word. On the word's own span: on what's around them it breaks up, and a
 * letter's tail must not interrupt it either.
 */
const DOTTED = 'underline decoration-dotted decoration-[1.5px] underline-offset-[0.22em] [text-decoration-skip-ink:none]'

/**
 * A phrase as the learner reads it, shown big. Lines break only between words, never at a hyphen
 * ("teuk-" / "kok" would read as two words); a single word wider than the line still may. With
 * `small`, a phrase that would take three lines at `size` gets that size instead. With `accent`
 * ([first word, how many]) only those words are in the accent color; with `pale` the others step back. `dotted`: a tap opens it (Phrase).
 */
export function Roman({
  r,
  lang,
  size,
  small,
  accent,
  pale,
  dotted,
  className,
}: {
  r: string
  lang?: string
  size: string
  small?: string
  accent?: [number, number]
  pale?: boolean
  dotted?: boolean
  className?: string
}) {
  const el = useRef<HTMLDivElement>(null)
  const [tooLong, setTooLong] = useState<string | null>(null)
  const long = tooLong === r
  // Measured before paint, at the big size.
  useLayoutEffect(() => {
    const d = el.current
    if (!small || !d || long) return
    if (d.offsetHeight > 2.5 * parseFloat(getComputedStyle(d).lineHeight)) setTooLong(r)
  }, [r, small, long])
  const words = r.split(' ')
  const accented = (i: number) => accent && i >= accent[0] && i < accent[0] + accent[1]
  return (
    <div ref={el} lang={lang} className={cn(long ? small : size, 'text-balance font-bold tracking-tight', dotted ? 'leading-snug' : 'leading-tight', !accent && 'text-accent', className)}>
      {words.length < 2 && !dotted
        ? r
        : words.map((w, i) => (
            <Fragment key={i}>
              {i > 0 && ' '}
              <span className={cn('inline-block max-w-full', dotted && DOTTED, accented(i) ? 'text-accent' : pale && 'text-muted/70')}>{w}</span>
            </Fragment>
          ))}
    </div>
  )
}

/** Romanization inside running text: like Roman, a line never breaks at a hyphen. `end` stays with the last word. `dotted` as in Roman. */
export function WholeWords({ r, end, dotted }: { r: string; end?: ReactNode; dotted?: boolean }) {
  const words = r.split(' ')
  return words.map((w, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className={cn('whitespace-nowrap', dotted && DOTTED)}>
        {w}
        {i === words.length - 1 && end}
      </span>
    </Fragment>
  ))
}

/** For a KhmerBit with a line to itself: one line of text, but it takes taps like a button. */
export const LINE_44 = 'relative before:absolute before:inset-x-0 before:-inset-y-2.5'

/** The language being learned inside running text, where its words aren't known: Khmer as its romanization; tap to hear it. */
export function KhmerBit({ r, audio, lang, className }: { r: string; audio?: string; lang?: string; className?: string }) {
  const { playing, play } = useAudio(audio ?? '')
  const t = useT('phrases').note
  if (!audio)
    return (
      <b lang={lang} className="font-semibold text-accent">
        <WholeWords r={r} />
      </b>
    )
  return (
    <button
      type="button"
      lang={lang}
      onClick={() => void play()}
      aria-label={t.hear(r)}
      className={cn(
        BIT,
        playing && 'bg-accent-soft',
        className,
      )}
    >
      <WholeWords r={r} end={<Volume2 aria-hidden size={14} strokeWidth={2.25} className={cn('ml-1 inline-block align-[-0.1em]', !playing && 'opacity-60')} />} />
    </button>
  )
}

/** What a bit inside running text looks like when it can be tapped. */
const BIT = '-mx-1 inline whitespace-normal rounded-md px-1 text-left font-semibold text-accent box-decoration-clone transition-colors hover:bg-accent-soft'

/** A bit whose words open: a tap plays it. */
function OpeningBit({ id, r, audio, lang, chips, from }: { id: string; r: string; audio?: string; lang?: string; chips: WordChip[]; from?: string }) {
  const place = useContext(WordPlace)
  const play = () => void (audio && playAudio(audio))
  const { open, tap } = useOpens(id, play)
  const { playing } = useAudio(audio ?? '')
  const alone = chips.length === 1
  return (
    <button
      type="button"
      lang={lang}
      aria-expanded={alone ? undefined : open}
      aria-haspopup={alone ? 'dialog' : undefined}
      onClick={(e) => {
        if (!alone) return tap(e)
        e.stopPropagation()
        if (endsSelection(e)) return
        play()
        place?.open({ km: chips[0].km, from, heard: !!audio })
      }}
      className={cn(BIT, 'select-text', (playing || (open && !alone)) && 'bg-accent-soft')}
    >
      <WholeWords r={r} dotted />
    </button>
  )
}

/**
 * Rich text where Khmer shows as romanization (and English as itself) that you can tap: one word plays and its sheet opens, several
 * play and their words open as a row under the text. What the deck doesn't know word by word only plays. `from`: the note it's about.
 */
export function RomanText({ segments, from }: { segments: Segment[]; from?: string }) {
  const { deck } = useDeck()
  const sheet = useContext(WordPlace) !== null
  const id = useId()
  const bits = segments.map((s) => {
    if ('t' in s) return null
    const bit = 'km' in s ? { km: s.km, r: s.r } : { km: '', r: s.en, lang: 'en' }
    const chips = chipsOf(deck, { ...bit, words: s.words })
    // A single word opens nothing where there's no sheet for it.
    return { ...bit, audio: s.audio, chips: chips.length > 1 || sheet ? chips : [] }
  })
  return (
    <>
      {segments.map((_, i) => {
        const bit = bits[i]
        if (!bit) return <span key={i}>{textAt(segments, i)[1]}</span>
        // A line may end at a button, even before a comma: what touches the word stays with it.
        return (
          <span key={i} className="whitespace-nowrap">
            {textAt(segments, i - 1)[2]}
            {bit.chips.length ? <OpeningBit id={`${id} ${i} ${bit.r}`} from={from} {...bit} /> : <KhmerBit r={bit.r} audio={bit.audio} lang={bit.lang} />}
            {textAt(segments, i + 1)[0]}
          </span>
        )
      })}
      {bits.map((bit, i) => bit && bit.chips.length > 1 && <BitWords key={i} id={`${id} ${i} ${bit.r}`} chips={bit.chips} from={from} />)}
    </>
  )
}

/** The words of the open bit, under the whole text: in the middle of a line they would tear it apart. */
function BitWords({ id, chips, from }: { id: string; chips: WordChip[]; from?: string }) {
  const { open } = useOpens(id, () => {})
  const row = useRef<HTMLSpanElement>(null)
  useScrollTo(row, open)
  return (
    open && (
      <span ref={row} className="block scroll-my-7">
        <WordChips words={chips} from={from} start className="animate-fade whitespace-normal py-1.5" />
      </span>
    )
  )
}

/** Plain text in three pieces: what closes the word before it (", " without the space), the rest, and what opens the word after it. */
export function textAt(segments: Segment[], i: number): [closes: string, text: string, opens: string] {
  const s = segments[i]
  if (!s || !('t' in s)) return ['', '', '']
  const closes = (i > 0 && /^[,.;:!?)”’"…។៕៖ៗ]+/.exec(s.t)?.[0]) || ''
  const rest = s.t.slice(closes.length)
  const opens = (i < segments.length - 1 && /[(“‘"]+$/.exec(rest)?.[0]) || ''
  return [closes, rest.slice(0, rest.length - opens.length), opens]
}
