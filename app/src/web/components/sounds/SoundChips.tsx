import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import type { SoundGuide } from '@shared/content'
import { cn } from '../../lib/cn'
import { useT } from '../../lib/i18n'
import { TAP_44 } from '../ui/PlayButton'

/**
 * "Tricky: ng at the start of a sound": the hard sounds of a word or phrase, each a link to
 * its guide. `leaves={false}`: only what they are, where nothing may lead away.
 */
export function SoundChips({ sounds, leaves = true, className }: { sounds: SoundGuide[]; leaves?: boolean; className?: string }) {
  const t = useT('enapp').sounds
  if (!sounds.length) return null
  return (
    <ul aria-label={t.tricky} className={cn('flex flex-wrap justify-center gap-2', className)}>
      {sounds.map((s) => {
        const name = (
          <span>
            <span className="text-muted">{t.trickyOne}</span> {s.title}
          </span>
        )
        return (
          <li key={s.id}>
            {leaves ? (
              <Link to={`/sounds/${s.id}`} onClick={(e) => e.stopPropagation()} className={cn(TAP_44, CHIP, 'pr-2.5 transition-colors hover:bg-line')}>
                {name}
                <ChevronRight size={15} aria-hidden className="shrink-0 text-faint" />
              </Link>
            ) : (
              <span className={cn(CHIP, 'pr-3.5')}>{name}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const CHIP = 'inline-flex min-h-9 items-center gap-1 rounded-full bg-surface-2 py-1.5 pl-3.5 text-left text-[14px] leading-snug'
