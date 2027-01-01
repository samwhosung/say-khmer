import { Fragment, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import type { Course, Deck, DrillPrice } from '@shared/content'
import { playAudio, stopAudio, useAudioTrouble } from '../lib/audio'
import { cn } from '../lib/cn'
import { useDeck } from '../lib/content'
import { useFace } from '../lib/course'
import { amountsOf, askAgain, dealDrill, DRILL_SETS, drillPool, drillSets, fullForm, lastSet, type DrillSet, type DrillStep } from '../lib/drill'
import { useT } from '../lib/i18n'
import { usePlayData } from '../lib/play/data'
import { newSeed, seeded } from '../lib/play/round'
import { useSettings } from '../lib/settings'
import { PHRASE_SIZE, PhraseTop } from '../components/PhraseTop'
import { Choices } from '../components/play/Choices'
import { NumberSwitches } from '../components/play/NumberSwitches'
import { Waiting } from '../components/play/PlayGate'
import { Round, useTwoAnswers } from '../components/play/Round'
import { RoundEnd } from '../components/play/RoundEnd'
import { useEndActions, useProgress, useRounds } from '../components/play/useRounds'
import { useRoundSound } from '../components/play/useRoundSound'
import { Roman } from '../components/RomanText'
import { CueLine } from '../components/study/CardCue'
import type { EndPhrase } from '../components/study/endPicks'
import { SideHeading, stop } from '../components/study/SideHeading'
import { SoundTrouble } from '../components/study/SoundTrouble'
import { Button } from '../components/ui/Button'
import { PlayButton, SlowButton } from '../components/ui/PlayButton'
import { useLeave } from '../components/ui/useLeave'
import { wordClip } from '../components/word/tap'

/**
 * The drill for prices (/drill/prices) and, where the deck has them, times and phone numbers: hear five, each picked from four, then
 * say the same five. After each one its words stand there with what each of them says. /drill/numbers is whichever he chose last.
 * Nothing is scheduled or synced; the round's audio is fetched up front, so it works offline.
 */
export default function Drill() {
  const { kind } = useParams()
  if (kind === 'numbers') return <Navigate to={`/drill/${lastSet()}`} replace />
  const known = DRILL_SETS.find((k) => k === kind)
  return known ? <NumberDrill kind={known} /> : <Navigate to="/" replace />
}

function NumberDrill({ kind }: { kind: DrillSet }) {
  const t = useT('enapp').numbers
  const { backToToday } = useT('study')
  const navigate = useNavigate()
  const { deck } = useDeck()
  const words = usePlayData()?.met.words
  const kinds = useMemo(() => (deck ? drillSets(deck) : []), [deck])
  if (!deck) return <Waiting />
  // A typed or shared link to a drill this deck hasn't got: another one, if there is.
  if (kinds.length && !kinds.includes(kind)) return <Navigate to={`/drill/${kinds[0]}`} replace />
  if (!kinds.length)
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-bg px-8 text-center">
        <p className="max-w-xs text-[16px] text-muted">{t.missing}</p>
        <Button variant="secondary" onClick={() => navigate('/')}>
          {backToToday}
        </Button>
      </div>
    )
  if (!words) return <Waiting />
  return <Rounds key={kind} deck={deck} words={words} kind={kind} kinds={kinds} />
}

/** All a round can play: the amounts, then every word of them. */
const drillSounds = (deck: Deck, steps: DrillStep[]): string[] => [
  ...new Set([...steps.flatMap(({ price }) => [price.audio, price.audioSlow]), ...steps.flatMap(({ price: { words, spk } }) => (words ?? []).flatMap(({ km }) => wordClip(deck, { km, spk }) ?? []))]),
]

interface Choice {
  deck: Deck
  kind: DrillSet
  kinds: DrillSet[]
}

function Rounds({ deck, words, ...choice }: Choice & { words: ReadonlySet<string> }) {
  const { items, n, again, only } = useRounds('prices', (used, rng) => dealDrill(deck, drillPool(deck, choice.kind, words), used, rng))
  return <Play key={n} deck={deck} {...choice} steps={items} onAgain={again} onOnly={(missed) => only(askAgain(missed, seeded(newSeed())))} />
}

/** No line breaks inside a group of a phone number: that's how it's said. */
const grouped = (r: string) => r.split(', ').map((group) => group.replaceAll(' ', '\u00a0')).join(', ')

/** An amount as it was asked, to hear once more at the end. In Say English what it means is the figure, as it was in the round. */
const missedPhrase = ({ as, price: p }: DrillStep, course: Course): EndPhrase => ({
  km: course === 'en' ? p.display : p.km,
  r: p.kind === 'phone' ? grouped(p.r) : p.r,
  en: p.display,
  audio: p.audio,
  audioSlow: p.audioSlow,
  words: p.words,
  spk: p.spk,
  whose: as === 'hear' ? 'theirs' : 'his',
})

function Play({ deck, kind, kinds, steps, onAgain, onOnly }: Choice & { steps: DrillStep[]; onAgain: () => void; onOnly: (missed: DrillStep[]) => void }) {
  const t = useT('play')
  const { tasks, show } = useT('cards')
  const { drill, numbers } = useT('enapp')
  const [{ autoplay }] = useSettings()
  const { course } = useFace()
  const { at, item: step, missed, answer, undo } = useProgress('prices', steps, (x) => x.id)
  /** What he tapped, and the one whose answer he looked at. */
  const [picked, setPicked] = useState<number | null>(null)
  const [turned, setTurned] = useState<number | null>(null)
  useRoundSound(useMemo(() => drillSounds(deck, steps), [deck, steps]))
  // Each one to hear says its price by itself (unless autoplay is off). One to say waits in silence, whatever was still playing.
  useEffect(() => {
    if (step?.as === 'hear' && autoplay) void playAudio(step.price.audio)
    else stopAudio()
    // Only when the question changes.
  }, [step])
  const leave = useLeave('/')
  const over = amountsOf(missed)
  const amounts = amountsOf(steps).length
  const end = useEndActions(onAgain, { missed: over.length, only: () => onOnly(missed) })
  const go = (had: boolean, byItself = false) => {
    setPicked(null)
    setTurned(null)
    answer(had, { undo: !byItself })
  }
  const answers = useTwoAnswers((had) => go(had))
  const takeBack =
    undo &&
    (() => {
      setTurned(null)
      undo()
    })

  if (!step)
    return (
      // By amount, like the list and the button under it: one he heard but couldn't say he has missed.
      <RoundEnd title={t.round.score(amounts - over.length, amounts)} missed={over.map((x) => missedPhrase(x, course))} actions={end} onUndo={takeBack}>
        <NumberSwitches kind={kind} kinds={kinds} className="mt-4 short:mt-3" />
      </RoundEnd>
    )

  const { price } = step
  const hear = step.as === 'hear'
  const answered = hear ? picked !== null : turned === at
  const shared = {
    name: numbers.short[kind],
    step: at,
    done: at,
    of: steps.length,
    onClose: leave,
    onUndo: takeBack,
    answered,
    // With the answer: before, the sheet would give it away.
    flag: answered ? { id: price.id, label: numbers.flag[kind] } : null,
  }
  const play = (slow: boolean) => void playAudio(slow ? price.audioSlow : price.audio)
  // On the first question only: who wants something else says so before he starts. Once it's answered it makes room for the words.
  // With big phone text it takes two rows, and would push the play button behind the four answers: then it comes after it.
  const choice = at === 0 && !answered && <NumberSwitches kind={kind} kinds={kinds} className="mb-5 short:mb-3 low:landscape:mb-0 max-[260px]:order-last max-[260px]:my-3" />

  if (hear) {
    const ok = picked === step.answer
    const question = { verb: tasks.listen.verb, line: numbers.question[kind], back: numbers.question[kind] }
    return (
      <Round {...shared} task="listen" words={question} onPlay={play} big={answered ? { label: t.round.next, run: () => go(ok, true) } : null}>
        <SideHeading key={answered ? 'back' : 'front'}>
          {answered ? (
            <>
              {ok ? drill.right : stop(drill.itWas(price.display))} <Said price={price} />
            </>
          ) : (
            question.back
          )}
        </SideHeading>
        <div data-price={price.id} className={cn('flex w-full flex-1 flex-col items-center gap-5 short:gap-4', answered ? 'low:landscape:flex-row' : 'low:landscape:gap-2')}>
          <div className="flex w-full flex-1 flex-col items-center justify-center low:landscape:flex-row low:landscape:gap-6">
            {choice}
            {answered ? <Words deck={deck} price={price} heard /> : <Heard price={price} kind={kind} first={at === 0 && kinds.length > 1} />}
          </div>
          <Choices
            step={at}
            choices={step.options.map((o) => ({ key: o.display, children: o.display }))}
            answer={step.answer}
            picked={picked}
            onPick={(i) => !answered && setPicked(i)}
            className="low:landscape:grid-cols-4 low:landscape:max-w-none"
            aside
          />
        </div>
      </Round>
    )
  }
  const head = numbers.sayHead?.[kind]
  return (
    <Round
      {...shared}
      task="say"
      words={head}
      onPlay={answered ? play : undefined}
      big={{
        label: show.say,
        run: () => {
          setTurned(at)
          if (autoplay) play(false)
        },
      }}
      answers={answered ? answers : null}
    >
      <SideHeading key={answered ? 'back' : 'front'}>
        {answered ? (
          <>
            <Said price={price} /> {price.display}
          </>
        ) : (
          `${stop(head?.ask ?? tasks.say.ask)} ${price.display}`
        )}
      </SideHeading>
      <div data-price={price.id} className="flex w-full flex-col items-center text-center">
        {choice}
        {answered ? <Words deck={deck} price={price} also={step.also} /> : <Amount price={price} />}
      </div>
    </Round>
  )
}

/** For screen readers: how it's said. */
function Said({ price }: { price: DrillPrice }) {
  const { targetLang } = useFace()
  return <span lang={targetLang}>{stop(price.r)}</span>
}

/** One to hear: who says it, and the voice. If that won't load, how it's spelled comes by itself, as on a card. */
function Heard({ price, kind, first }: { price: DrillPrice; kind: DrillSet; first: boolean }) {
  const t = useT('enapp').numbers
  const { targetLang } = useFace()
  const files = [price.audio, price.audioSlow]
  const silent = useAudioTrouble(files) !== null
  return (
    <div className="flex flex-col items-center text-center">
      {/* Say English's only names the drill, which the question does. Turned sideways, the choice above needs its room. */}
      {!price.ctx.includes(t.short[kind]) && <CueLine className={cn('mb-6 short:mb-4 low:mb-2', first && 'low:landscape:hidden')}>{price.ctx}</CueLine>}
      {/* Side by side on a short phone, so that the four amounts are in sight. */}
      <div className="flex flex-col items-center gap-4 short:flex-row">
        <PlayButton src={price.audio} size="xl" variant="ink" label={t.playAgain[kind]} className="short:size-20 tiny:size-16 low:max-[230px]:size-12" />
        <SlowButton src={price.audioSlow} />
      </div>
      <SoundTrouble files={files} className="mt-2" />
      {silent && <Roman r={price.r} lang={targetLang} size="text-[24px] low:text-[20px]" className="mt-1" />}
    </div>
  )
}

/** One to say: the amount as it stands on a tag or a banknote, and nothing else. */
function Amount({ price }: { price: DrillPrice }) {
  return (
    // A phone number is long: with big phone text its last digits would be out of sight.
    <div className={cn('font-bold leading-tight tracking-tight text-balance tabular-nums', price.kind === 'phone' ? 'text-[34px]' : 'text-[44px]')}>{price.display}</div>
  )
}

/** The answer, either way: how it's said, and what each word of it says. `also`: what else would have been right. */
function Words({ deck, price, heard = false, also = [] }: { deck: Deck; price: DrillPrice; heard?: boolean; also?: string[] }) {
  const { course, targetLang } = useFace()
  const [{ showKhmerScript }] = useSettings()
  const t = useT('enapp').numbers
  const full = fullForm(deck, price)
  return (
    <div className="flex w-full flex-col items-center gap-3 text-center animate-rise">
      <PhraseTop
        r={price.r}
        phrase={
          // In the groups he says it in, as many as fit on a line.
          price.kind === 'phone' && (
            <div lang={targetLang} className="flex flex-wrap justify-center gap-x-3">
              {price.r.split(', ').map((group, i, all) => (
                <Fragment key={i}>
                  {i > 0 && ' '}
                  <Roman r={i < all.length - 1 ? `${group},` : group} size={PHRASE_SIZE.small} />
                </Fragment>
              ))}
            </div>
          )
        }
        meaning={price.display}
        meaningFirst={heard}
        script={course === 'km' && showKhmerScript && price.km}
        audio={price.audio}
        slow={price.audioSlow}
        theirs={heard}
        trouble={[]}
        words={price.words}
        spk={price.spk}
      />
      {full && <p className="text-[15px] leading-snug text-muted text-balance">{t.shortFor(full)}</p>}
      {also.length > 0 && <p className="text-[15px] leading-snug text-muted text-balance">{t.alsoWorks(also)}</p>}
    </div>
  )
}
