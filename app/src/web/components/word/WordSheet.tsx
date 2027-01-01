import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigationType, useParams, useSearchParams } from 'react-router'
import { noteAudio, ownWord, phrasebookSide, type Note } from '@shared/content'
import { SOUNDS_ON } from '../../lib/app'
import { playAudio } from '../../lib/audio'
import { notesWithWord, useDeck } from '../../lib/content'
import { useFace } from '../../lib/course'
import { useT } from '../../lib/i18n'
import { useKnowledge, type Knowledge } from '../../lib/knowledge'
import { useSettings } from '../../lib/settings'
import { soundsOfWord } from '../../lib/sounds'
import { createStore } from '../../lib/store'
import { Art } from '../Art'
import { Phrase, phraseOf } from '../Phrase'
import { SayIt } from '../sounds/SayIt'
import { SoundChips } from '../sounds/SoundChips'
import { PlayButton } from '../ui/PlayButton'
import { Sheet } from '../ui/Sheet'
import { OpenPhrase, tappedHere, wordClip, type TappedWord } from './tap'

/** How many of a common word's phrases show at first. */
const FIRST = 8
/** In study and in a round: enough to see how it's used, and then back to the card. */
const FEW = 5

/** The word whose whole list he opened last: still open when he comes back from one of its phrases. */
let allOf: string | null = null

/** The phrase he opened last from each word's sheet: in view again when Back returns to it. */
const openedFrom = new Map<string, string>()

/** "(not)" and "not", "(your) name" and "name", "yet?" and "yet" are one meaning. */
function sameMeaning(a: string, b: string): boolean {
  const forms = (s: string) => {
    const plain = s.toLowerCase()
    const all = [plain, plain.replace(/[()]/g, ''), plain.replace(/\([^)]*\)/g, '')].map((x) => x.replace(/\s+/g, ' ').trim())
    return [...all, ...all.map((x) => x.replace(/[?!.…]+$/, '').trim())].filter((x) => x)
  }
  const mine = forms(a)
  return forms(b).some((x) => mine.includes(x))
}

/** What the sheet says it means: here, where it was tapped, and what else it can mean. `here` is missing where that's all the lexicon has anyway. */
export function meanings(lexicon: string | undefined, here: string | undefined): { here?: string; also: string[] } {
  const all = lexicon?.split(/\s+\/\s+/).filter((g) => g) ?? []
  // Tapped where its whole entry stands, as on a pasted message: that says nothing about here.
  if (!here || here === lexicon) return { also: all }
  return { here, also: all.filter((g) => !sameMeaning(g, here)) }
}

/** A word's phrases, the useful ones on top: those he has met, then the short ones. */
export function wordPhrases(notes: Note[], knowledge: ReadonlyMap<string, Knowledge> | null): Note[] {
  const unmet = (n: Note) => ((knowledge?.get(n.id) ?? 'new') === 'new' ? 1 : 0)
  return [...notes].sort((a, b) => unmet(a) - unmet(b) || a.r.length - b.r.length || a.pos - b.pos)
}

/**
 * One word (`km` is its lexicon key): how it reads, what it means here, its sound, which plays as the sheet opens, and the phrases that
 * use it. `tapped`: as it was tapped (on a page that keeps the word in its address it's remembered). `leaves={false}`: nothing in it
 * leads to another page, so its phrases open right here.
 */
export function WordSheet({ km, tapped, leaves = true, onClose }: { km: string | null; tapped?: TappedWord | null; leaves?: boolean; onClose: () => void }) {
  const { deck } = useDeck()
  const [{ autoplay }] = useSettings()
  const knowledge = useKnowledge()
  const word: TappedWord | null = km === null ? null : (tapped ?? tappedHere(km) ?? { km })
  // The phrase it was tapped in is no news. On a phrase's own page that's the page's.
  const { noteId } = useParams()
  const from = word?.from ?? noteId
  const alone = word?.alone
  const phrases = useMemo(() => (deck && km && !alone ? wordPhrases(notesWithWord(deck, km).filter((n) => n.id !== from), knowledge) : []), [deck, km, from, alone, knowledge])
  const [all, setAll] = useState(allOf)
  const { face, course, targetLang } = useFace()
  const t = useT('phrases')

  const [params] = useSearchParams()
  const returned = useNavigationType() === 'POP' && km !== null && params.get('word') === km
  const last = (returned && openedFrom.get(km)) || null
  const lastRow = useRef<HTMLLIElement>(null)
  const top = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (last) {
      lastRow.current?.scrollIntoView({ block: 'center' })
      return
    }
    // Another word, from a phrase further down in the sheet: it starts at the top, and the focus doesn't stay on a chip that's gone.
    top.current?.parentElement?.scrollTo(0, 0)
    if (document.activeElement === document.body) top.current?.focus({ preventScroll: true })
  }, [km, tapped, last])

  // Not when he comes back to it, nor when it's heard already.
  const ready = !!deck
  useEffect(() => {
    const clip = deck && word && !word.heard && !returned && autoplay ? wordClip(deck, word) : undefined
    if (clip) void playAudio(clip)
    // Only when a word opens, not when a newer deck or setting arrives.
  }, [ready, km, tapped])

  /** In the sheet one phrase is open at a time too, and the one under it stays open. */
  const opened = useMemo(() => createStore<string | null>(null), [km])

  if (!deck || !word || !km) return null

  // Words missing from the lexicon still have a chip in the phrases using them.
  const lex = deck.lexicon[km]
  const entry = lex ?? notesWithWord(deck, km)[0]?.words.find((w) => w.km === km)
  const r = entry?.r ?? km
  const { here, also } = meanings(lex?.g ?? entry?.g, word.g)
  const sound = wordClip(deck, word)
  // Say it yourself against your own kind of voice, and the sounds in it that are hard to get right.
  const model = SOUNDS_ON ? ownWord(deck, lex) : undefined
  const sounds = SOUNDS_ON ? soundsOfWord(deck, km) : []

  // Spelled the same, said differently: only those he can meet in a phrase.
  const alike = (lex?.alike ?? []).flatMap((w) => (deck.lexicon[w] && notesWithWord(deck, w).length ? deck.lexicon[w] : []))

  // One more than the first few isn't worth a button.
  const shown = !leaves ? phrases.slice(0, FEW) : all === km || phrases.length <= FIRST + 1 ? phrases : phrases.slice(0, FIRST)

  return (
    <Sheet
      open
      onClose={onClose}
      label={t.word.label(r)}
      title={<span className="text-[13px] font-medium uppercase tracking-wider text-muted">{t.word.title}</span>}
    >
      <div ref={top} tabIndex={-1} className="flex flex-col items-center gap-1 pb-5 pt-1 text-center outline-none">
        <div lang={targetLang} className="text-[32px] font-bold leading-tight tracking-tight text-accent">{r}</div>
        {here && also.length > 0 ? (
          <>
            <p className="text-[17px] text-balance khmer:text-[19px]">
              <span className="text-muted">{t.word.here}</span> {here}
            </p>
            <p className="text-[14px] text-balance text-muted khmer:text-[16px]">
              {t.word.also} {also.join(', ')}
            </p>
          </>
        ) : (
          (here ?? also.length > 0) && <p className="text-[17px] text-balance khmer:text-[19px]">{here ?? also.join(' / ')}</p>
        )}
        {course === 'km' && (
          <div lang="km" className="text-[22px] text-muted">
            {km}
          </div>
        )}
        {sound && <PlayButton src={sound} label={t.list.play(r)} className="mt-2" />}
        {alike.map((w) => (
          <div key={w.km} className="mt-3 flex items-center gap-2 text-[15px] leading-snug text-muted">
            <p className="min-w-0">{t.word.alike(w.r, w.g)}</p>
            {w.audio && <PlayButton src={w.audio} variant="soft" label={t.word.playAlike(w.r, w.g)} />}
          </div>
        ))}
      </div>

      {phrases.length > 0 && (
        <section className="border-t border-line pt-4">
          <h3 className="mb-1 text-[13px] font-medium text-muted">
            {t.word.inPhrases(phrases.length, !!from)}
          </h3>
          {leaves ? (
            <ul className="-mx-2">
              {shown.map((n) => (
                <li key={n.id} ref={n.id === last ? lastRow : undefined} className="flex items-center gap-2 pr-2">
                  {/* No onClose: the address changes, and Back returns to this sheet. */}
                  <Link
                    to={`/phrases/${n.id}`}
                    onClick={() => openedFrom.set(km, n.id)}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2"
                  >
                    <Art noteId={n.id} className="size-10" />
                    <div className="min-w-0 flex-1">
                      <div lang={targetLang} className="text-[15px] font-semibold text-accent">{n.r}</div>
                      <div className="text-[14px] khmer:text-[16px]">{face(n).meaning}</div>
                    </div>
                  </Link>
                  <PlayButton src={noteAudio(n, phrasebookSide(n)).audio} variant="soft" label={t.list.play(n.r)} />
                </li>
              ))}
            </ul>
          ) : (
            <OpenPhrase.Provider value={opened}>
              <ul className="flex flex-col gap-1">
                {shown.map((n) => (
                  <li key={n.id} className="py-1">
                    <Phrase of={phraseOf(n, phrasebookSide(n))} whose={n.dir === 'L' ? 'theirs' : 'his'} size="sm" />
                  </li>
                ))}
              </ul>
            </OpenPhrase.Provider>
          )}
          {leaves && shown.length < phrases.length && (
            <button
              type="button"
              className="mt-2 flex min-h-11 w-full items-center justify-center rounded-full text-[15px] font-semibold text-accent hover:bg-surface-2"
              onClick={() => setAll((allOf = km))}
            >
              {t.word.showAll(phrases.length)}
            </button>
          )}
        </section>
      )}
      {(model || sounds.length > 0) && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-4">
          {model && <SayIt model={model} km={km} compact />}
          <SoundChips sounds={sounds} leaves={leaves} />
        </div>
      )}
    </Sheet>
  )
}
