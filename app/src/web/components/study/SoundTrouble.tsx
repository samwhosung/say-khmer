import { useEffect, useState, type ComponentProps } from 'react'
import { Link } from 'react-router'
import { useAudioTrouble, wontLoad } from '../../lib/audio'
import { cn } from '../../lib/cn'
import { useT } from '../../lib/i18n'
import { IN_APP } from '../../lib/inApp'
import { firstRunDue, firstRunOpen } from '../../lib/intro'
import { useStudyData } from '../../lib/scheduler'
import { setWith } from '../../lib/soundSets'
import { soundNotice } from '../../lib/trouble'
import { Phrase } from '../Phrase'

const link = 'inline-flex min-h-11 items-center px-2 font-semibold text-accent underline-offset-2 hover:underline'

/** Right under a play button, only while one of its clips won't load: say so, and offer another try. `start`: from the left, as what stands around it. */
export function SoundTrouble({ files, start, className }: { files: string[]; start?: boolean; className?: string }) {
  const retry = useAudioTrouble(files)
  const t = useT('study').faces
  const c = useT('common')
  // The line at the top may still be there from the list he came from, over the phrase.
  useEffect(() => void (retry && soundNotice.set(null)), [retry])
  if (!retry) return null
  return (
    // Beside "Try again" is meant for it, and doesn't show the answer.
    <div role="status" data-sound-trouble onClick={(e) => e.stopPropagation()} className={cn('flex flex-col text-[14px] text-muted animate-fade', start ? 'items-start' : 'items-center', className)}>
      {/* With big phone text "Try again" goes under it, in one piece. */}
      <div className={cn('flex flex-wrap items-center', !start && 'justify-center text-center')}>
        {navigator.onLine ? t.noSound : t.noSoundOffline}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            retry()
          }}
          className={link}
        >
          {c.tryAgain}
        </button>
      </div>
      {/* Offline and it didn't play, so it isn't saved on this phone. Not in the first run or its quick check: it would lead him out of there. */}
      {!navigator.onLine && !IN_APP && !firstRunOpen.get() && !firstRunDue() && <SaveSounds file={files.find((f) => wontLoad([f]))} />}
    </div>
  )
}

/** A phrase that stands on a card (Phrase), which says under its play button when its sound won't load: a line at the top would lie over the head. */
export function CardPhrase(props: ComponentProps<typeof Phrase>) {
  const { audio, audioSlow } = props.of
  return <Phrase {...props} trouble={<SoundTrouble start files={[audio, audioSlow].filter((f) => !!f) as string[]} />} />
}

/** To the downloads in Settings, with the name of the one that has this sound: he may have saved another. */
function SaveSounds({ file }: { file?: string }) {
  const data = useStudyData()
  const t = useT('study').faces
  const sets = useT('offline')
  const [set] = useState(() => data && file && setWith(data, file))
  return (
    <Link to="/settings#offline" onClick={(e) => e.stopPropagation()} className={cn(link, '-mt-2 text-center')}>
      {t.saveSounds}
      {set && `: ${sets[set]}`}
    </Link>
  )
}
