// How a phrase looks wherever it's shown whole (decisions/0024): its drawing on top, the phrase, its sound, and then every word of it.
// A card's answer side, a first look, its page, the first run, the warm-up of a set and the games all draw it with this, so it's the
// same everywhere.
import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import type { WordChip } from '@shared/content'
import { useArt, useDrawingsSettled } from '../lib/art'
import { playAudio } from '../lib/audio'
import { cn } from '../lib/cn'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { Art, ART_ON_TOP } from './Art'
import { Roman } from './RomanText'
import type { Piece } from './study/BuildUp'
import { SoundTrouble } from './study/SoundTrouble'
import { PlayButton, SequenceSlowButton } from './ui/PlayButton'
import { useOpens } from './word/tap'
import { WordChips } from './WordChips'

/** A drawing lower than this says nothing any more. */
const LEAST = 56

/** The phrase's letters, and what they are where it would take three lines. */
export const PHRASE_SIZE = { size: 'text-[28px] low:text-[24px]', small: 'text-[24px] low:text-[21px]' }

/** Where an element starts in the scrolling page, counted from the page's top. An animation that moves it makes no difference. */
export function topOf(el: HTMLElement, page: HTMLElement): number {
  let y = 0
  for (let e: Element | null = el; e instanceof HTMLElement && e !== page && page.contains(e); e = e.offsetParent) y += e.offsetTop
  return y
}

/** Past the border of a bubble, and still in the gap after it: its last line alone looks like a slip of the pen. */
const PAST = 4

/** The same place, or right after the first thing that the page would begin in the middle of: a line or a bubble cut in half looks broken. */
function notThrough(y: number, words: HTMLElement, page: HTMLElement): number {
  const above: [from: number, to: number][] = []
  for (let e: Element | null = words; e && e !== page; e = e.parentElement)
    for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s instanceof HTMLElement) above.push([topOf(s, page), topOf(s, page) + s.offsetHeight + PAST])
  return Math.max(y, ...above.filter(([from, to]) => from < y && y < to).map(([, to]) => to))
}

/**
 * How much is missing until an element is in sight, with the page at its top. What lies under the fade at the lower edge (MoreBelow), or
 * under what stays there (Choices), can hardly be seen.
 */
function missing(el: HTMLElement, page: HTMLElement): number {
  const over = [...page.querySelectorAll<HTMLElement>('[data-fade]')].filter((e) => getComputedStyle(e).position === 'sticky')
  const fade = Math.max(0, ...over.map((e) => e.offsetHeight))
  return topOf(el, page) + el.offsetHeight - (page.clientHeight - fade)
}

/** The drawing gets lower by what `need` says is missing, and leaves when there's nothing left of it. */
function makeRoom(drawing: HTMLElement | SVGSVGElement, need: () => number): void {
  drawing.style.height = drawing.style.display = ''
  const more = need()
  const left = drawing.getBoundingClientRect().height - more
  if (more > 0 && left < LEAST) drawing.style.display = 'none'
  else if (more > 0) drawing.style.height = `${left}px`
}

/** Calls `fit` before paint, and again when the page or `words` gets another size. */
function useFit(words: RefObject<HTMLElement | null>, fit: (page: HTMLElement) => void, deps: unknown[]) {
  useLayoutEffect(() => {
    const page = words.current?.closest('main')
    if (!page) return
    fit(page)
    // Also right after this, still before paint: when the screen has put a new card at its top.
    const seen = new ResizeObserver(() => fit(page))
    seen.observe(page)
    seen.observe(words.current!)
    return () => seen.disconnect()
  }, deps)
}

/** On a front: what he is to say has to be in sight, whatever stands above it. */
export function useRoomFor(art: RefObject<SVGSVGElement | null>, words: RefObject<HTMLElement | null>, svg: unknown) {
  useFit(words, (page) => void (art.current && words.current && makeRoom(art.current, () => missing(words.current!, page))), [svg])
}

/**
 * The phrase and its sound have to be in sight, on every phone and with every size of text, and the first row of its words if the
 * drawing can make room for it. Where the phrase is long, or a question stands above it, the drawing gets lower, and leaves when
 * there's nothing left of it. If that isn't enough for the phrase and its sound, the page starts a little lower: what's above his
 * answer he has just read. Before paint, so nothing is seen to move. On a page that isn't a card's (its `main` is as high as what's
 * in it) there's always room.
 */
function useInSight(art: () => HTMLElement | SVGSVGElement | null, words: RefObject<HTMLDivElement | null>, sound: RefObject<HTMLDivElement | null>, chips: RefObject<HTMLDivElement | null>, svg: unknown) {
  const put = useRef(0)
  useFit(
    words,
    (page) => {
      const w = words.current
      if (!w) return
      const need = () => Math.max(missing(w, page), missing(sound.current ?? w, page))
      const drawing = art()
      if (drawing)
        makeRoom(drawing, () => {
          const row = chips.current?.querySelector('button')
          const more = row ? missing(row, page) : 0
          // Not for words that stay out of sight even without it.
          return more <= drawing.getBoundingClientRect().height ? Math.max(need(), more) : need()
        })
      const lower = need()
      // Where he has scrolled himself it only ever goes on. Where this put it, it's worked out anew: he may have turned the phone.
      if (page.scrollTop !== put.current && lower <= page.scrollTop) return
      page.scrollTop = lower > 0 ? Math.min(notThrough(lower, w, page), topOf(w, page) - 8) : 0
      put.current = page.scrollTop
    },
    [svg],
  )
}

export function PhraseTop({
  drawing,
  r,
  accent,
  phrase,
  meaning,
  script,
  meaningFirst,
  audio,
  slow,
  theirs,
  trouble,
  label,
  words: chips,
  closed = false,
  spk,
  from,
  under,
  piece,
}: {
  /** The note whose drawing goes with it. */
  drawing?: string
  r: string
  /** Only these of its words are in orange: [the first, how many]. */
  accent?: [number, number]
  /** The phrase, drawn in a way of its own (a phone number in its groups). */
  phrase?: ReactNode
  meaning: string
  /** In Khmer letters, right under the spelling. */
  script?: string | false
  /** Where the meaning is what he wants to know: he has just heard the phrase, or it's new. */
  meaningFirst?: boolean
  audio?: string
  slow?: string
  /** Somebody else has just said it: their voice is ink, orange is his. */
  theirs?: boolean
  /** The id of what stands over it ("You could say"), part of its name for a screen reader: the same words may stand in a note under it. */
  label?: string
  /** Right under the play button it says so when its sound won't load, or one of these. Without it the screen has a place of its own for that. */
  trouble?: string[]
  /** Every word of it with its meaning, always open. Each opens its sheet, in the voice of `spk`; `from` is the phrase's note. */
  words?: WordChip[]
  /** They wait for a tap on the phrase, as they do under every smaller one (Phrase): the very first phrase somebody sees. */
  closed?: boolean
  spk?: 'f' | 'm'
  from?: string
  /** Under all of it, on a row of its own: nothing above moves with and without it. */
  under?: ReactNode
  /** While he builds it up: only the piece he's at is in orange, and the play button plays that. null: he could, but isn't. */
  piece?: Piece | null
}) {
  const { targetLang } = useFace()
  const { note: t, list } = useT('phrases')
  const c = useT('common')
  const { svg } = useArt(drawing ?? '')
  const settled = useDrawingsSettled()
  const art = useRef<SVGSVGElement>(null)
  const place = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const sound = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const id = useId()
  useInSight(() => art.current ?? place.current, words, sound, row, svg)
  const means = (
    <div className={cn('text-balance', meaningFirst ? 'text-[24px] font-semibold leading-snug low:text-[20px]' : 'py-1 text-[17px] text-muted khmer:py-0.5 khmer:text-[19px] khmer:text-fg low:py-px')}>
      {meaning}
    </div>
  )
  const of = (phrase: string) => phrase.split(' ').length
  const plays = piece?.audio ?? audio
  const waits = closed && !!chips?.length
  const { open, tap } = useOpens(waits ? id : null, () => void (plays && playAudio(plays)))
  const big = phrase || <Roman r={r} lang={targetLang} dotted={waits} accent={piece ? [of(r) - of(piece.r), of(piece.r)] : accent} pale={!!piece} {...PHRASE_SIZE} />
  return (
    <div className="flex w-full flex-col items-center gap-4 text-center tiny:gap-2.5">
      {/* Its place is kept while the drawings load, as high as the drawing will be, or the first phrase would jump. */}
      {drawing && (svg || settled ? <Art ref={art} noteId={drawing} className={ART_ON_TOP} /> : <span ref={place} aria-hidden className={ART_ON_TOP} />)}
      {/* On a phone held sideways they stand beside each other: it's wide enough, and too low for both. */}
      <div className="flex w-full flex-col items-center gap-4 tiny:gap-2.5 low:landscape:flex-row low:landscape:justify-center low:landscape:gap-6">
        <div ref={words} className="flex flex-col items-center gap-1.5 low:gap-1">
          {meaningFirst && means}
          {plays ? (
            // No dotted line where its words are open already.
            <button
              type="button"
              onClick={tap}
              aria-expanded={waits ? open : undefined}
              aria-labelledby={label && `${label} ${id}`}
              className="select-text text-center"
            >
              <span id={id} className="block">
                {big}
              </span>
            </button>
          ) : (
            big
          )}
          {script && (
            <div lang="km" className="text-[20px] text-muted low:text-[17px]">
              {script}
            </div>
          )}
          {!meaningFirst && means}
        </div>
        {audio && (
          // Beside the words there has to be room for the way to the next piece.
          <div className={cn('flex shrink-0 flex-col items-center gap-2', piece !== undefined && 'low:landscape:min-w-40 low:landscape:items-start')}>
            <div ref={sound} className="flex min-h-16 items-center gap-3 low:min-h-12">
              {/* The way to the next piece lies where "slow" is, so nothing moves. */}
              <div className="relative">
                <PlayButton src={piece?.audio ?? audio} size="lg" variant={theirs && !piece ? 'ink' : 'accent'} label={piece ? t.hear(piece.r) : list.play(r)} />
                {piece && <div className="absolute inset-y-0 left-full flex w-max items-center pl-3">{piece.next}</div>}
              </div>
              {slow && <SequenceSlowButton files={[slow]} label={`${c.slow} “${r}”`} className={cn(piece && 'invisible')} />}
            </div>
            {trouble && <SoundTrouble files={[audio, slow, ...trouble].filter((f) => !!f) as string[]} className="-my-1" />}
          </div>
        )}
      </div>
      {!!chips?.length && (!closed || open) && (
        <div ref={row} className="w-full">
          <WordChips words={chips} spk={spk} from={from} single />
        </div>
      )}
      {under}
    </div>
  )
}
