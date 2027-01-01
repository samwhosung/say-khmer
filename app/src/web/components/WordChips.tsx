import type { WordChip } from '@shared/content'
import { cn } from '../lib/cn'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { rememberWord, useWord } from './word/tap'

/** What opens in a gray box would be gray on gray there. */
export const ON_GRAY = 'in-[.bg-surface-2]:[--kd-surface-2:var(--kd-surface)]'

/**
 * The word-by-word breakdown of a phrase. Tap a chip to open the word, in the voice of `spk`; `from` is the phrase's note. One word
 * alone is no breakdown, unless `single` asks for it. `start`: from the left, under a line of a conversation. `onWord`: for a screen
 * that opens the word itself.
 */
export function WordChips({
  words,
  spk,
  from,
  onWord,
  single,
  start,
  className,
}: {
  words: WordChip[]
  spk?: 'f' | 'm'
  from?: string
  onWord?: (km: string) => void
  single?: boolean
  start?: boolean
  className?: string
}) {
  const { targetLang } = useFace()
  const openWord = useWord()
  const t = useT('phrases').search
  if (words.length < (single ? 1 : 2)) return null
  return (
    // Spans, because it also opens inside a paragraph (RomanText).
    <span role="group" aria-label={t.words} className={cn(ON_GRAY, 'flex flex-wrap gap-1.5', !start && 'justify-center', className)}>
      {words.map((w, i) => (
        <button
          key={i}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            const word = { km: w.km, g: w.g, spk, from }
            if (!onWord) return openWord(word)
            rememberWord(word)
            onWord(w.km)
          }}
          // Khmer letters have feet (ខ្ញុំ), on some phones longer ones than here.
          className={cn('flex min-w-12 max-w-full flex-col items-center rounded-xl bg-surface-2 px-2.5 pt-1.5 leading-tight transition-colors hover:bg-line', targetLang ? 'pb-2' : 'pb-1.5')}
        >
          <span lang={targetLang} className={cn('font-semibold text-accent', targetLang ? 'text-[17px]' : 'text-[15px]')}>{w.r}</span>
          {/* Khmer letters are finer than Latin ones: at 12 px nobody reads them. */}
          <span className={cn(targetLang ? 'text-[15px]' : 'text-[12px] text-muted')}>{w.g}</span>
        </button>
      ))}
    </span>
  )
}
