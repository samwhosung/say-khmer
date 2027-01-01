import type { ReactNode } from 'react'
import { ownWord, type Deck, type Lexeme, type Reply } from '@shared/content'
import type { MessagePart } from '../../lib/khmerText'
import { useFace } from '../../lib/course'
import { wantsEmergency } from '../../lib/emergency'
import { useT } from '../../lib/i18n'
import { isForHim, splitThemes } from '../../lib/topics'
import type { Place } from '../../lib/places'
import type { SearchResult, Section } from '../../lib/search'
import { useSettings } from '../../lib/settings'
import { Phrase } from '../Phrase'
import { PlayButton } from '../ui/PlayButton'
import { useWord } from '../word/WordHost'
import { AmountCard } from './AmountCard'
import { EmergencyNumbers } from './EmergencyNumbers'
import { PhraseList } from './PhraseList'
import { PlaceRow } from './PlaceRow'
import { WantedPhrase } from './WantedPhrase'

const Heading = ({ children }: { children: ReactNode }) => <h2 className="px-1 pb-1 pt-2 text-[13px] text-muted">{children}</h2>

/** Who is who depends on age, not on who is speaking: without this both would read "you / me". */
const WHO: Record<string, string> = { បង: 'older: you / me', អូន: 'younger: you / me' }

/** The deck's meanings without their explanations, short enough for a chip; whole where two words here would read the same. */
function shortMeanings(words: Lexeme[]): (word: Lexeme) => string {
  const short = (w: Lexeme) => WHO[w.km] ?? (w.g.replace(/\s*\([^)]*\)/g, '') || w.g)
  return (word) => (words.some((w) => w.km !== word.km && short(w) === short(word)) ? word.g : short(word))
}

/** Words that match a one-word search: tap to hear, or open the word. */
function FoundWords({ deck, words }: { deck: Deck; words: Lexeme[] }) {
  const t = useT('phrases')
  const openWord = useWord()
  const { targetLang } = useFace()
  const meaning = shortMeanings(words)
  return (
    <ul aria-label={t.search.words} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {words.map((w) => {
        const audio = ownWord(deck, w)
        return (
          <li key={w.km} className="flex shrink-0 items-center rounded-full border border-line bg-surface pr-1">
            <button type="button" onClick={() => openWord({ km: w.km })} className="flex min-h-12 items-center rounded-full pl-4 pr-2 text-left">
              <span>
                <span lang={targetLang} className="mr-1 text-[17px] font-semibold text-accent">{w.r}</span>{' '}
                <span className="text-[15px] text-muted khmer:text-[17px] khmer:text-fg">{meaning(w)}</span>
              </span>
            </button>
            {audio && <PlayButton src={audio} variant="soft" label={t.list.play(w.r)} />}
          </li>
        )
      })}
    </ul>
  )
}

/** A message someone sent him, word by word. What the deck doesn't know stays as written. */
function MessageWords({ parts, deck }: { parts: MessagePart[]; deck: Deck }) {
  const t = useT('phrases').search
  const openWord = useWord()
  const meaning = shortMeanings(parts.flatMap(({ km }) => (km && deck.lexicon[km]) || []))
  return (
    <section aria-label={t.message} className="flex flex-wrap gap-1.5 pb-2 pt-1">
      {parts.map(({ text, km }, i) => {
        const word = km ? deck.lexicon[km] : undefined
        return word ? (
          <button
            key={i}
            type="button"
            onClick={() => openWord({ km: word.km })}
            className="flex min-h-12 min-w-12 flex-col items-center justify-center rounded-xl bg-surface-2 px-2.5 leading-tight transition-colors hover:bg-line"
          >
            <span className="text-[15px] font-semibold text-accent">{word.r}</span>
            <span className="text-[12px] text-muted khmer:text-[15px] khmer:text-fg">{meaning(word)}</span>
          </button>
        ) : (
          <span key={i} lang="km" className="flex min-h-12 items-center rounded-xl border border-dashed border-line px-2.5 text-[15px] text-muted">
            {text}
          </span>
        )
      })}
    </section>
  )
}

/** What he could say back. */
const Replies = ({ replies }: { replies: Reply[] }) => (
  <ul>
    {replies.map((reply) => (
      <li key={reply.km} className="border-b border-line py-2.5">
        <Phrase of={reply} whose="his" />
      </li>
    ))}
  </ul>
)

interface Props {
  deck: Deck
  query: string
  theme: string | null
  result: SearchResult
  /** The row on top opens a list on this same screen. */
  onList: () => void
}

/** Everything found for what's in the search box, best first (lib/search.ts). */
export function SearchResults({ deck, query, theme, result, onList }: Props) {
  const t = useT('phrases')
  const { sections, words, meant, message, found, amount, places = [], missing } = result
  const [{ topics }] = useSettings()
  const themeLabel = (theme && deck.themes.find((th) => th.id === theme)?.label) || undefined

  const heading = ({ kind, notes }: Section) =>
    ({ hits: t.list.matches(notes.length, themeLabel), elsewhere: t.search.elsewhere, sounds: t.search.soundsLike, close: t.search.close })[kind]
  const empty = !sections.length && !amount && !words.length && !message
  // A set or a theme of a topic he didn't pick stands below the phrases: "toilet" isn't about school.
  const isHis = ({ pack, theme: th }: Place) => (pack ? isForHim(pack.topic, topics) : !splitThemes(deck, topics).more.includes(th!))
  const his = sections.length ? places.filter(isHis) : places
  const rows = (list: Place[]) => list.map((p) => <PlaceRow key={`${p.pack?.id} ${p.theme?.id} ${p.group}`} deck={deck} place={p} onList={onList} />)

  return (
    <>
      {wantsEmergency(query) && <EmergencyNumbers />}
      {rows(his)}
      {amount && <AmountCard key={amount.said.display} deck={deck} said={amount.said} phrase={amount.note} />}
      {meant && (
        <p aria-live="polite" className="px-1 pb-1 pt-2 text-[15px] font-semibold">
          {t.search.didYouMean(meant, words[0].km)}
        </p>
      )}
      {words.length > 0 && <FoundWords deck={deck} words={words} />}
      {message && <MessageWords parts={message.parts} deck={deck} />}

      {missing && !empty && (
        <p aria-live="polite" className="px-1 pb-1 pt-2 text-[15px] font-semibold">
          {t.search.missing(missing)}
        </p>
      )}
      <div aria-live="polite">{themeLabel && sections[0]?.kind === 'elsewhere' && <Heading>{t.search.noneIn(themeLabel)}</Heading>}</div>
      {sections.map((s, i) => (
        <section key={s.kind} className={i > 0 ? 'pt-4' : undefined}>
          <div aria-live={i === 0 ? 'polite' : undefined}>
            <Heading>{heading(s)}</Heading>
          </div>
          <PhraseList notes={s.notes} topics={topics} />
        </section>
      ))}

      {his.length < places.length && <div className="pt-4">{rows(places.filter((p) => !his.includes(p)))}</div>}

      {!!message?.replies.length && (
        <section className="pt-4">
          <Heading>{t.search.replies}</Heading>
          <Replies replies={message.replies} />
        </section>
      )}

      {empty && (
        <div className="flex flex-col items-center px-6 pt-8 text-center" aria-live="polite">
          <p className="max-w-full text-balance text-[17px] font-semibold [overflow-wrap:anywhere]">{missing ? t.search.missing(missing) : t.list.nothing(query)}</p>
          {/* It's a word everybody knows, written right: another way to write it won't help. */}
          {!missing && (
            <p className="mt-1 max-w-xs text-[15px] text-muted">
              {t.list.hint.lead} <span className="whitespace-nowrap">{t.list.hint.a}</span>, <span className="whitespace-nowrap">{t.list.hint.b}</span>
              {t.list.hint.end}
            </p>
          )}
        </div>
      )}
      {!found && !amount && !message && <WantedPhrase key={query} query={query} deckVersion={deck.version} />}
    </>
  )
}
