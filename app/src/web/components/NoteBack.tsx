import type { ReactNode } from 'react'
import { Maximize2 } from 'lucide-react'
import { isHeard, situationOf, type CardKind, type Note } from '@shared/content'
import { cn } from '../lib/cn'
import { getNote, useDeck } from '../lib/content'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { BOX, BoxText } from './BoxRow'
import { HowToRead, useNewToSpelling } from './intro/HowToRead'
import { CopyIcon } from './phrases/CopyButton'
import { phraseOf, replyOf } from './Phrase'
import { PhraseTop } from './PhraseTop'
import { KhmerBit, LINE_44, RomanText } from './RomanText'
import { buildSteps, useBuildUp } from './study/BuildUp'
import { AlsoRight, useAlsoRight } from './study/OtherWays'
import { CardPhrase, SoundTrouble } from './study/SoundTrouble'
import { TapHint } from './study/YourLine'
import { chipsOf } from './word/tap'
import { WordChips } from './WordChips'

/**
 * A phrase with everything about it: the answer side of a card, a first look, its page. Always in the same order, so that nothing
 * on top changes from phrase to phrase: the drawing, the phrase, its sound, its words one by one (PhraseTop); then in one box what
 * else there is to know, each with its label.
 */
export function NoteBack({
  note,
  meaningFirst,
  showKhmer = true,
  side,
  others,
  asked = false,
  about,
  build = side !== 'listen',
  buildStrong,
  theirs,
  onShowKhmer,
  voices,
  copyReply,
  className,
}: {
  note: Note
  /** The card this answers, if any. It picks the voice: 'say' uses the male model voice. */
  side?: CardKind
  /** On the phrase page, beside `voices`. */
  others?: ReactNode
  /** He has just said something for it: the box has what else would be right ("Also works"), and the question this answers. */
  asked?: boolean
  /**
   * Also gives its situation: his own, so a phrase that answers a question comes with that question and whoever asks it, as on its
   * Say front; its `ctx` is about somebody else who says it, somewhere else. A function makes that question a way there. Not on the
   * answer side of a card, where that line is the question and stays on top (CardCue).
   */
  about?: true | ((question: Note, text: string) => ReactNode)
  /** Offers "Build it up", for a phrase with steps. That's for saying it, so not on a listen card. */
  build?: boolean
  /** Points at "Build it up": he keeps missing this phrase. */
  buildStrong?: boolean
  /** Somebody else has just said it: their voice is ink, orange is his (decisions/0024). */
  theirs?: boolean
  /** For a listen card and a first look, where what it means is the news. On a say card it's how it goes. */
  meaningFirst?: boolean
  showKhmer?: boolean
  /** Makes the Khmer script a button that shows it big, to hand the phone to someone. */
  onShowKhmer?: () => void
  /** The phrase page's him / her switch: under “Show someone”, so that one stays high. */
  voices?: ReactNode
  /** His own answer can be copied, to send it (Say English's phrase page). */
  copyReply?: boolean
  className?: string
}) {
  const phrase = phraseOf(note, side ?? 'listen')
  const { face } = useFace()
  const { meaning, script } = face(note)
  const t = useT('phrases')
  const { deck } = useDeck()
  const question = (about || asked) && deck && note.lead?.answers ? getNote(deck, note.lead.answers) : undefined
  const situation = about && (question ? question.lead?.hear : situationOf(note))
  const also = useAlsoRight(note, asked)
  const reply = replyOf(note)
  // Who answers it: whoever didn't just say it. On a say card that's the other person, and where the phrase is shown whole it depends on its line.
  const said = about ? !question && isHeard(note) : side !== 'say'
  const his = said && note.reply?.by !== 'them'
  const words = chipsOf(deck, note)
  const buildUp = useBuildUp(build ? note : undefined, { strong: buildStrong })
  // On the phrase page he may be holding the phone out to someone: "Show someone" comes right under the play button, building it up after.
  const page = !!onShowKhmer
  const howToRead = useNewToSpelling() && !page
  const opens = !page && (also.length > 0 || !!question || !!reply)
  const steps = (build ? buildSteps(note) : []).map((x) => x.audio)
  return (
    <div className={cn('flex flex-col items-center gap-4 text-center tiny:gap-2.5', className)}>
      <PhraseTop
        drawing={note.id}
        r={note.r}
        meaning={meaning}
        script={showKhmer && !page && script}
        meaningFirst={meaningFirst}
        audio={phrase.audio}
        slow={phrase.audioSlow}
        trouble={steps}
        words={page ? undefined : words}
        spk={phrase.spk}
        from={note.id}
        theirs={theirs}
        under={!page && buildUp.button}
        piece={buildUp.piece}
      />
      {page && script && (
        <button
          type="button"
          onClick={onShowKhmer}
          className="flex min-h-11 max-w-full flex-col justify-center items-center gap-0.5 rounded-2xl border border-line bg-surface px-6 py-2 transition-colors hover:bg-surface-2 active:bg-surface-2"
        >
          <span className="inline-flex items-center gap-2 text-[16px] font-semibold">
            <Maximize2 aria-hidden size={17} className="shrink-0" />
            {t.page.showThem}
          </span>
          {/* With big phone text the button itself has to fit above the tab bar; the script is one tap away. */}
          <span lang="km" className="text-[18px] text-muted low:hidden">
            {script}
          </span>
        </button>
      )}
      {page && (
        <>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 empty:hidden">
            {voices}
            {others}
          </div>
          {buildUp.button}
          {words.length > 0 && (
            <div className="w-full border-t border-line pt-4">
              <WordChips words={words} spk={phrase.spk} from={note.id} single />
            </div>
          )}
        </>
      )}
      {opens && <TapHint className="-mb-1.5" />}
      {(howToRead || situation || question || reply || also.length > 0 || note.note) && (
        <div className={BOX}>
          {howToRead && <HowToRead />}
          {situation && (
            <BoxText label={!question && isHeard(note) ? t.note.heard : t.note.situation}>
              <p data-cue>{situation}</p>
            </BoxText>
          )}
          {also.length > 0 && <AlsoRight notes={also} />}
          {question &&
            (typeof about === 'function' ? (
              about(question, `${t.page.answers} “${face(question).meaning}”`)
            ) : (
              <BoxText label={t.note.question}>
                {/* Somebody else's line: in ink here too. */}
                <div className="their-bubble">
                  <CardPhrase of={phraseOf(question, 'listen')} whose="theirs" />
                </div>
              </BoxText>
            ))}
          {reply && (
            <BoxText label={his ? t.note.reply : t.note.theirReply}>
              <div className={cn('flex items-start gap-1', !his && 'their-bubble')}>
                <div className="min-w-0 flex-1">
                  <CardPhrase of={reply} whose={his ? 'his' : 'theirs'} />
                </div>
                {copyReply && his && <CopyIcon text={reply.r} />}
              </div>
            </BoxText>
          )}
          {note.note && (
            <BoxText>
              <NoteText note={note} />
            </BoxText>
          )}
        </div>
      )}
    </div>
  )
}

/** What a phrase's note says. A bit of it whose sound won't load says so under the text. */
export function NoteText({ note }: { note: Note }) {
  const segments = note.note ?? []
  return (
    <>
      <RomanText segments={segments} from={note.id} />
      <SoundTrouble files={segments.flatMap((s) => ('audio' in s && s.audio ? [s.audio] : []))} />
    </>
  )
}

/** Another phrase in the box, such as what one answers: tap it to hear it. */
export function InTheBox({ r, audio, meaning, lang }: { r: string; audio?: string; meaning: string; lang?: string }) {
  return (
    <>
      <KhmerBit r={r} audio={audio} lang={lang} className={LINE_44} />
      <span className="text-muted khmer:text-[16px] khmer:text-fg"> — {meaning}</span>
    </>
  )
}
