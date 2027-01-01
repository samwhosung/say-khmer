import { useEffect, useMemo, useState } from 'react'
import { ownVoice, type Deck, type Note } from '@shared/content'
import { amountClips, amountWordClips, type SpokenAmount } from '../../lib/amounts'
import { joinClips } from '../../lib/joinClips'
import { useT } from '../../lib/i18n'
import { Phrase, type PhraseOf } from '../Phrase'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { SequencePlayButton } from '../ui/PlayButton'
import { useSheetParam } from '../word/useSheetParam'
import { ShowThem } from './ShowThem'

/** The amount said in one go: a clip the deck has, else its words' clips joined on the phone (null until they are, or if one is missing). */
function useAmountSound(deck: Deck, said: SpokenAmount): { audio: string; slow: string } | null {
  const ready = useMemo(() => amountClips(deck, said), [deck, said])
  const [joined, setJoined] = useState<{ said: SpokenAmount; audio: string; slow: string } | null>(null)
  useEffect(() => {
    if (ready) return
    let made: { audio: string; slow: string } | null = null
    let gone = false
    const drop = () => {
      if (made) [made.audio, made.slow].forEach((url) => URL.revokeObjectURL(url))
    }
    joinClips(amountWordClips(deck, said)).then(
      (clips) => {
        made = clips
        if (gone) drop()
        else setJoined({ said, ...clips })
      },
      () => {}, // offline without the audio: the play button below tries the words one by one
    )
    return () => {
      gone = true
      drop()
    }
  }, [ready, deck, said])
  return ready ?? (joined?.said === said ? joined : null)
}

/** "15000" in the search box: how to say it, to hear, word by word, or to show. `phrase`: the deck's own one for it, with a page to open. */
export function AmountCard({ deck, said, phrase }: { deck: Deck; said: SpokenAmount; phrase?: Note }) {
  const t = useT('phrases')
  const sound = useAmountSound(deck, said)
  // In the address, so Back closes the big screen and stays in the search. The amount itself, so that one left
  // there by a reload doesn't open it for the next number he types.
  const [showing, show, close] = useSheetParam('amount')
  const slow = sound?.slow ?? ''
  const audio = sound?.audio ?? ''
  // "Show someone" takes a phrase.
  const note: Note = { id: 'amount', pos: 0, theme: 'numbers', band: 1, dir: 'S', km: said.km, r: said.r, en: said.display, ctx: '', spk: ownVoice(deck), words: [], audio, audioSlow: slow, sayAudio: audio, sayAudioSlow: slow } // prettier-ignore
  // Without its Khmer letters: here they stand under it big, to show, whatever the settings say.
  const of: PhraseOf = {
    km: '',
    r: said.r,
    en: said.about ? t.search.about(said.display) : said.display,
    audio: sound?.audio,
    audioSlow: sound?.slow,
    words: phrase?.words.length ? phrase.words : said.words,
    noteId: phrase?.id,
  }
  return (
    <Card className="group mt-1 p-4">
      <div className="flex items-start gap-3">
        {/* Until its words are joined to one clip they play one by one, from the same place. */}
        {!sound && <SequencePlayButton files={amountWordClips(deck, said)} size="sm" label={t.list.play(said.r)} className="my-2" />}
        <Phrase of={of} whose="his" size="md" />
      </div>
      {/* In line with the phrase, and with its words once they are open. */}
      <div lang="km" className="ml-12 mt-1 text-[26px] font-semibold leading-snug group-has-[[aria-expanded=true]]:ml-0">
        {said.km}
      </div>
      <Button variant="secondary" block className="mt-3" onClick={() => show(said.display)}>
        {t.search.showThem}
      </Button>
      {showing === said.display && <ShowThem note={note} side="say" clips={amountWordClips(deck, said)} onClose={close} />}
    </Card>
  )
}
