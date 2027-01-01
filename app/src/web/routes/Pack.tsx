import { useEffect, useMemo } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import type { Pack as PackSet } from '@shared/content'
import { LearnNext } from '../components/phrases/LearnNext'
import { NumberDrillLink } from '../components/phrases/NumberDrillLink'
import { phrasebookMemory } from '../components/phrases/memory'
import { PhraseList } from '../components/phrases/PhraseList'
import { useListPlace } from '../components/phrases/useListPlace'
import { setSounds } from '../components/play/packClips'
import { PackPicture } from '../components/play/PackPicture'
import { PlayGate } from '../components/play/PlayGate'
import { SendOne } from '../components/play/SendOne'
import { BackScreen } from '../components/ui/BackScreen'
import { Button } from '../components/ui/Button'
import { useSheetParam } from '../components/word/useSheetParam'
import { WordInAddress } from '../components/word/WordHost'
import { WordSheet } from '../components/word/WordSheet'
import { prefetch, stopAudio } from '../lib/audio'
import { useT } from '../lib/i18n'
import { mayKeepSounds } from '../lib/nextSounds'
import type { PlayData } from '../lib/play/data'
import { canWarmUp, findPack, PACK_DRILL, packNotes, packProgress, saidToHim } from '../lib/play/packs'

/** One set: its phrases, and Warm up. */
export default function Pack() {
  const { id } = useParams()
  return (
    <PlayGate game="packs" live>
      {(d) => {
        const pack = findPack(d.deck, id)
        return pack ? <Page key={pack.id} {...d} pack={pack} /> : <Navigate to="/packs" replace />
      }}
    </PlayGate>
  )
}

function Page({ deck, met, pack }: PlayData & { pack: PackSet }) {
  useListPlace(`pack:${pack.id}`, true, { tab: false })
  const navigate = useNavigate()
  const t = useT('play').packs
  const notes = useMemo(() => packNotes(deck, pack), [deck, pack])
  const { met: count, total } = packProgress(deck, pack, met)
  const ready = canWarmUp(deck, pack, met)
  // A word of a line to send: its sheet is part of the address, as on the other pages.
  const [word, openWord, closeWord] = useSheetParam('word')
  // The order a phrase page opened from here swipes through.
  useEffect(() => void (phrasebookMemory.list = notes.map((n) => n.id)), [notes])
  // He opens it at home and needs it where there may be no signal: normal and slow, for the page and for Warm up.
  useEffect(() => void (mayKeepSounds() && prefetch(setSounds(deck, pack))), [deck, pack])
  useEffect(() => stopAudio, [])
  return (
    <BackScreen title={pack.title} back="/packs" backLabel={useT('common').back}>
      <div className="mx-auto flex max-w-md flex-col items-center pt-4 text-center">
        {!pack.send && <PackPicture pack={pack} className="size-36 short:size-28" />}
        <p className="mt-2 text-[17px] leading-snug text-balance">{pack.blurb}</p>
        <p className="mb-4 mt-1 text-[13px] text-muted tabular-nums">{t.met(count, total)}</p>
        {pack.send ? (
          <WordInAddress open={openWord}>
            <SendOne notes={notes} />
            <WordSheet km={word} onClose={closeWord} />
          </WordInAddress>
        ) : (
          ready && (
            <Button size="lg" block onClick={() => navigate(`/packs/${pack.id}/warm-up`)}>
              {t.warmUp}
            </Button>
          )
        )}
        <div className="mt-2 flex min-h-11 w-full flex-col items-center justify-center gap-2">
          <LearnNext notes={notes} />
        </div>
      </div>
      {PACK_DRILL[pack.id] && <NumberDrillLink deck={deck} set={PACK_DRILL[pack.id]} />}
      <h2 className="mt-6 px-1 text-[15px] font-semibold">{t.phrases}</h2>
      <div className="pb-8">
        {/* "What's the Wi-Fi password?" is anyone's to ask, but at the front desk the guest does. Lines to send are all his. */}
        <PhraseList notes={notes} hears={pack.send ? undefined : (n) => saidToHim(pack, n)} />
      </div>
    </BackScreen>
  )
}
