import { useMemo } from 'react'
import { Link } from 'react-router'
import { courseOf, type Course } from '@shared/content'
import { SOUNDS_ON } from '../../lib/app'
import { useDrawings } from '../../lib/art'
import { drillSets } from '../../lib/drill'
import { useT, type Strings } from '../../lib/i18n'
import { isReady, usePlayData, type PlayData } from '../../lib/play/data'
import { Art } from '../Art'

interface Tile {
  key: Exclude<keyof Strings<'play'>['strip'], 'label'>
  to: string
  /** The phrase whose drawing stands for it, picked to be read at 44 px: Say Khmer's, then Say English's. */
  art: [km: string, en: string]
  /** Where that isn't drawn, or not loaded yet. */
  emoji: string
  ready: (d: PlayData) => boolean
}

const PACKS: Tile = { key: 'packs', to: '/packs', art: ['on-my-way', 'en-phone-on-my-way'], emoji: '🛵', ready: isReady.packs }
const NUMBERS: Tile = { key: 'prices', to: '/drill/numbers', art: ['price-5000', 'en-bar-owe'], emoji: '🔢', ready: isReady.prices }
const PART: Tile = { key: 'part', to: '/play/part', art: ['sitting-chatting', 'en-lets-talk'], emoji: '🎭', ready: isReady.part }
const SOUNDS: Tile[] = SOUNDS_ON ? [{ key: 'sounds', to: '/sounds', art: ['sing-a-song', 'en-bar-another-song'], emoji: '👄', ready: (d) => !!d.deck.sounds?.length }] : []

/**
 * In the order in which they open for a newcomer, so that a new one comes at the end and the others stay where they are
 * (counted in the built decks). In Say English the numbers are there from the second day on.
 */
const TILES: Record<Course, Tile[]> = { km: [PACKS, ...SOUNDS, PART, NUMBERS], en: [PACKS, NUMBERS, ...SOUNDS, PART] }

/**
 * The optional practice under the day's main card, in one row, all in sight: the games that have enough for a round, the
 * number drill and Sounds. As many equal columns as the app has games: one that isn't open yet leaves its place at the end
 * empty, and the others don't move when it comes.
 */
export function PlayStrip() {
  const data = usePlayData()
  const t = useT('play').strip
  const all = data ? TILES[courseOf(data.deck)] : []
  const tiles = useMemo(() => (data ? all.filter((x) => x.ready(data)) : []), [data, all])
  if (!data || !tiles.length) return null
  // Where there's more than prices to practice, the tile says so.
  const label = (key: Tile['key']) => t[key === 'prices' && drillSets(data.deck).length > 1 ? 'numbers' : key]
  return (
    <nav aria-label={t.label} className="-mx-1 mt-2">
      <h2 className="px-1 pb-0.5 pt-1 text-[13px] font-semibold text-muted">{t.label}</h2>
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${all.length}, minmax(0, 1fr))` }}>
        {tiles.map((x) => (
          <li key={x.key}>
            <Link to={x.to} className="flex h-full flex-col items-center gap-1 rounded-card py-2 text-center transition-colors hover:bg-surface-2 active:bg-surface-2">
              <Picture art={x.art} emoji={x.emoji} />
              {/* On two lines where there's no room: nothing scrolls sideways. */}
              <span className="text-[13px] font-medium leading-tight">{label(x.key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Picture({ art, emoji }: { art: string[]; emoji: string }) {
  const svg = useDrawings()
  const drawn = art.find((id) => svg[id])
  if (drawn) return <Art noteId={drawn} className="size-11" />
  return (
    <span aria-hidden className="flex size-11 items-center justify-center text-[30px] leading-none">
      {emoji}
    </span>
  )
}
