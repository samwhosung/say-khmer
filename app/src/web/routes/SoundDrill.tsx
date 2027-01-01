import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Volume2 } from 'lucide-react'
import type { Course, Deck } from '@shared/content'
import { SOUNDS_ON } from '../lib/app'
import { playAudio, stopAudio } from '../lib/audio'
import { cn } from '../lib/cn'
import { useDeck } from '../lib/content'
import { useFace } from '../lib/course'
import { useT } from '../lib/i18n'
import { newSeed, seeded } from '../lib/play/round'
import { useSettings } from '../lib/settings'
import { ALL_SOUNDS, askPairs, findSound, makeSoundRounds, pairsOf, roundsAudio, saveBest, SOUND_ROUNDS, wordAudio, type SoundRound } from '../lib/sounds'
import { Choices } from '../components/play/Choices'
import { Round } from '../components/play/Round'
import { RoundEnd } from '../components/play/RoundEnd'
import { useEndActions, useProgress, useRounds } from '../components/play/useRounds'
import { useRoundSound } from '../components/play/useRoundSound'
import { NoSounds } from '../components/sounds/NoSounds'
import type { EndPhrase } from '../components/study/endPicks'
import { SideHeading, stop } from '../components/study/SideHeading'
import { SoundTrouble } from '../components/study/SoundTrouble'
import { PlayButton } from '../components/ui/PlayButton'
import { useLeave } from '../components/ui/useLeave'

/**
 * The ear drill: hear one word of a minimal pair, pick which it was.
 * /drill/sounds mixes every sound; /drill/sounds/:id drills one. Nothing goes in the event log;
 * the best score per sound is kept on this device. The round's audio is fetched up front.
 */
export default function SoundDrill() {
  return SOUNDS_ON ? <SoundDrillRoute /> : <Navigate to="/" replace />
}

function SoundDrillRoute() {
  const { id } = useParams()
  const { deck } = useDeck()
  if (!deck?.sounds?.some((s) => s.pairs.length)) return <NoSounds />
  if (id && !findSound(deck, id)?.pairs.length) return <Navigate to="/sounds" replace />
  return <Rounds key={id ?? ''} deck={deck} soundId={id ?? null} />
}

function Rounds({ deck, soundId }: { deck: Deck; soundId: string | null }) {
  const { items, n, whole, again, only } = useRounds('sounds', (used, rng) => makeSoundRounds(deck, soundId, SOUND_ROUNDS, rng, used))
  return <Play key={n} soundId={soundId} rounds={items} whole={whole} onAgain={again} onOnly={(missed) => only(askPairs(missed, seeded(newSeed())))} />
}

/** A missed pair: the word that played, and above it, heard first, the one it was taken for. */
function missedPair({ options, answer, voice, audio }: SoundRound, course: Course, his: string): EndPhrase {
  const [word, other] = [options[answer], options[1 - answer]]
  // In Say English what it means is in Khmer (useFace), and its key is the English.
  return { ...(course === 'en' ? { km: word.g, en: word.r } : { km: word.km, en: word.g }), r: word.r, audio, spk: voice, whose: 'theirs', to: { r: other.r, audio: wordAudio(other, voice), as: his } }
}

function Play({ soundId, rounds, whole, onAgain, onOnly }: { soundId: string | null; rounds: SoundRound[]; whole: boolean; onAgain: () => void; onOnly: (missed: SoundRound[]) => void }) {
  const t = useT('play').round
  const { tasks } = useT('cards')
  const { drill, sounds } = useT('enapp')
  const ear = sounds.drill
  const { course, targetLang } = useFace()
  const [{ autoplay }] = useSettings()
  const { at, item: round, right, asked, missed, answer } = useProgress('sounds', rounds, (r) => r.pair.id)
  const [picked, setPicked] = useState<number | null>(null)
  useRoundSound(useMemo(() => roundsAudio(rounds), [rounds]))
  // Each one says its word by itself (unless autoplay is off); the big button says it again.
  useEffect(() => {
    if (round && autoplay) void playAudio(round.audio)
    else stopAudio()
    // Only when the question changes.
  }, [round])
  // Only the missed ones again is no score to beat.
  const over = !round && whole
  useEffect(() => void (over && saveBest(soundId ?? ALL_SOUNDS, right, asked)), [over])
  const up = soundId ? `/sounds/${soundId}` : '/sounds'
  const leave = useLeave(up)
  const pairs = pairsOf(missed)
  const end = useEndActions(onAgain, { missed: pairs.length, only: () => onOnly(pairs), up })
  const next = useCallback(() => {
    setPicked(null)
    answer(picked === round?.answer, { undo: false })
  }, [answer, picked, round])

  if (!round) return <RoundEnd title={t.score(right, asked)} missed={pairs.map((r) => missedPair(r, course, drill.yourAnswer))} actions={end} />

  const answered = picked !== null
  const word = round.options[round.answer]
  const question = { verb: tasks.listen.verb, line: ear.question, back: ear.question }
  return (
    <Round
      name={ear.name}
      step={at}
      done={at}
      of={rounds.length}
      onClose={leave}
      onPlay={() => void playAudio(round.audio)}
      task="listen"
      words={question}
      answered={answered}
      flag={answered ? { id: round.pair.id } : null}
      big={answered ? { label: t.next, run: next } : null}
    >
      <SideHeading key={answered ? 'back' : 'front'}>
        {answered ? (
          <>
            {picked === round.answer ? drill.right : stop(drill.itWas(word.r))} {word.g}
          </>
        ) : (
          ear.question
        )}
      </SideHeading>
      <div data-pair={round.pair.id} data-target={round.target} data-voice={round.voice} className={cn('flex w-full flex-1 flex-col items-center gap-5 short:gap-4', answered ? 'low:landscape:flex-row' : 'low:landscape:gap-2')}>
        <div className="flex w-full flex-1 flex-col items-center justify-end pb-[8vh] text-center short:pb-0 tiny:justify-center low:justify-center">
          <div className="flex flex-col items-center gap-5 short:gap-3 low:landscape:flex-row low:landscape:gap-6">
            <p className="text-[14px] text-muted">{round.sound.title}</p>
            <PlayButton src={round.audio} size="xl" variant="ink" label={ear.playAgain} className="short:size-20 tiny:size-16" />
          </div>
          <SoundTrouble files={[round.audio]} className="mt-2" />
          {/* Its place is kept, and all of it stands right above the two words, so that the play button stays where it is too. No link to the guide: it would end the round. */}
          <div className={cn('mt-5 flex max-w-xs flex-col gap-1.5 text-[15px] leading-snug text-muted short:mt-3', answered ? 'animate-fade' : 'invisible tiny:hidden low:hidden')}>
            {round.pair.note && <p>{round.pair.note}</p>}
            <p>
              {round.sound.short}
              {!targetLang && '.'}
            </p>
            <p>{ear.compare}</p>
          </div>
        </div>
        <Choices
          step={at}
          choices={round.options.map((o, i) => {
            const name = `${o.r}, ${o.g}`
            return {
              key: o.km,
              name: answered ? ear.hearIt(`${name}${i === round.answer ? ` ${drill.rightAnswer}` : i === picked ? ` ${drill.yourAnswer}` : ''}`) : name,
              children: (
                <>
                  <span lang={targetLang} className="text-[22px] font-bold leading-tight text-accent">
                    {o.r}
                  </span>
                  <span className="mt-0.5 text-[14px] font-normal leading-snug text-muted khmer:text-[16px] khmer:text-fg">{o.g}</span>
                  {/* Its place is kept, or the words would move under his finger. */}
                  <Volume2 aria-hidden size={14} className={cn('mt-1 low:landscape:hidden', !answered && 'invisible')} />
                </>
              ),
            }
          })}
          answer={round.answer}
          picked={picked}
          stays
          aside
          className="low:landscape:max-w-none"
          // Once it's answered, to compare the two.
          onPick={(i) => (answered ? void playAudio(wordAudio(round.options[i], round.voice)) : setPicked(i))}
        />
      </div>
    </Round>
  )
}
