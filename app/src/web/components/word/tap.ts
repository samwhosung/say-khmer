// What a tap does wherever a phrase stands with its meaning: on the phrase, its words open under it; on a word, its sheet opens.
import { createContext, useContext, useEffect, useMemo, type MouseEvent, type RefObject } from 'react'
import { courseOf, ownWord, type Deck, type WordChip } from '@shared/content'
import { playAudio } from '../../lib/audio'
import { useDeck } from '../../lib/content'
import { createStore, useStore, type Store } from '../../lib/store'

// ---------------------------------------------------------------- a word

/** A word as it was tapped: its key in the lexicon, what it means there (`g`), who says it, and the phrase it stands in. */
export interface TappedWord {
  km: string
  g?: string
  /** The voice of whoever says the line. Without it, the learner's own. */
  spk?: 'f' | 'm'
  /** The note it was tapped in: its sheet doesn't list that one again. */
  from?: string
  /** The tap has played it already. */
  heard?: boolean
  /** On a front: its sheet lists no phrases, one of them may be the answer. */
  alone?: boolean
}

/** Where a word's sheet opens, and whether anything in it may lead to another page. Null: nowhere (WordHost). */
export const WordPlace = createContext<{ open: (word: TappedWord) => void; leaves: boolean } | null>(null)

/** The same place for words on a front, before the answer is out: their sheets list no phrases, as one of them is often the answer. */
export function useAlone() {
  const place = useContext(WordPlace)
  return useMemo(() => place && { ...place, open: (word: TappedWord) => place.open({ ...word, alone: true }) }, [place])
}

/** The words tapped on each page. The address of a page (?word=…) says which word is open, but not what it means there or who says it. */
const tappedOn = new Map<string, TappedWord>()
const onThisPage = (km: string) => `${window.location.pathname} ${km}`
export const rememberWord = (word: TappedWord): void => void tappedOn.set(onThisPage(word.km), word)
export const tappedHere = (km: string): TappedWord | undefined => tappedOn.get(onThisPage(km))

/** A word in a voice, the other one where that's all there is. */
export function wordClip(deck: Deck, { km, spk }: TappedWord): string | undefined {
  const word = deck.lexicon[km]
  return spk ? (spk === 'm' ? (word?.audioM ?? word?.audio) : (word?.audio ?? word?.audioM)) : ownWord(deck, word)
}

/** Opens a word's sheet. On a screen that has none, the word only plays. */
export function useWord(): (word: TappedWord) => void {
  const place = useContext(WordPlace)
  const { deck } = useDeck()
  return (
    place?.open ??
    ((word) => {
      const clip = deck && wordClip(deck, word)
      if (clip) void playAudio(clip)
    })
  )
}

const bare = (s: string) => s.replace(/[?!.,…។]/g, '').trim()

/**
 * The words that open under a phrase. One word alone has no chips of its own in the deck, so it gets the lexicon's. None: an older
 * deck doesn't say what it's made of.
 */
export function chipsOf(deck: Deck | null, { km, r, words }: { km: string; r: string; words?: WordChip[] }): WordChip[] {
  if (words?.length || !deck) return words ?? []
  const key = courseOf(deck) === 'en' ? bare(r).toLowerCase() : bare(km)
  const word = Object.hasOwn(deck.lexicon, key) ? deck.lexicon[key] : undefined
  return word ? [{ km: key, r: word.r, g: word.g }] : []
}

// ---------------------------------------------------------------- a phrase

/** The phrase that is open: one at a time on the screen, and one in a sheet on top of it. */
export const OpenPhrase = createContext<Store<string | null>>(createStore<string | null>(null))

/** What was selected as the finger or the mouse came down. A tap on something selected long ago is a tap like any other. */
let selectedBefore = ''
const selected = () => window.getSelection()?.toString() ?? ''
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => (selectedBefore = selected()), true)

/** Whether this click only ends a selection, for the phone's translator or to copy: then nothing opens or closes. */
export function endsSelection(e: Pick<MouseEvent, 'detail' | 'currentTarget'>, before = selectedBefore): boolean {
  const now = e.detail > 0 ? selected() : ''
  return now !== '' && now !== before && e.currentTarget.contains(window.getSelection()!.anchorNode)
}

/** Open it, which plays it, or close it, which is silent. Without an id there's nothing to open: every tap plays it. */
export function tapPhrase(opened: Store<string | null>, id: string | null, play: () => void): void {
  const closes = id !== null && opened.get() === id
  if (id !== null) opened.set(closes ? null : id)
  if (!closes) play()
}

/** One phrase's share of that: whether it's open, and what a tap does. */
export function useOpens(id: string | null, play: () => void): { open: boolean; tap: (e: MouseEvent) => void } {
  const opened = useContext(OpenPhrase)
  const open = useStore(opened) === id && id !== null
  return {
    open,
    tap: (e) => {
      e.stopPropagation() // on a front a tap anywhere else shows the answer
      if (!endsSelection(e)) tapPhrase(opened, id, play)
    },
  }
}

/** What has just opened comes into sight: on the last phrase of a screen its words would open below it, or under the fade (MoreBelow), which its scroll margin has to clear. */
export function useScrollTo(what: RefObject<HTMLElement | null>, open: boolean): void {
  useEffect(() => {
    if (open) what.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [open, what])
}
