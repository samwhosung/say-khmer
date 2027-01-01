import type { Settings } from '@shared/api'
import { isDaily, type CardKind } from '@shared/content'
import { getNote, useDeck } from '../../lib/content'
import type { Knowledge } from '../../lib/knowledge'
import { dayStart } from '../../lib/day'
import { comesBack } from '../../lib/rest'
import { isKnownWell, isTricky, type CardState } from '../../lib/scheduler'
import { useSettings } from '../../lib/settings'
import { cn } from '../../lib/cn'
import { useT, type Strings } from '../../lib/i18n'
import { useTapGuard } from '../ui/ActionBar'
import { Card } from '../ui/Card'
import { fromNow } from '../ui/format'
import { KnowledgeDot } from './KnowledgeDot'

type Tone = 'muted' | 'accent' | 'good' | 'again'

const tones: Record<Tone, { pill: string; dot: string }> = {
  muted: { pill: 'bg-surface-2 text-muted', dot: 'bg-faint' },
  accent: { pill: 'bg-accent-soft text-fg', dot: 'bg-accent' },
  good: { pill: 'bg-good-soft text-fg', dot: 'bg-good' },
  again: { pill: 'bg-again-soft text-fg', dot: 'bg-again' },
}

/** When a review comes, in whole study days, so it never names a day on which the phrase still rests. `had`: when any card of it was answered. */
const nextReview = (s: CardState, had: readonly number[], settings: Settings, now: number) => fromNow(dayStart(comesBack(s, had, settings), settings), dayStart(now, settings))

function describe(s: CardState, had: readonly number[], settings: Settings, now: number, t: Strings<'phrases'>['progress']): { label: string; detail?: string; tone: Tone; knowledge?: Knowledge } {
  if (s.suspended) return { label: t.hidden, detail: t.hiddenDetail, tone: 'muted' }
  if (s.buriedUntil && s.buriedUntil > now) return { label: t.skippedToday, detail: t.backTomorrow, tone: 'muted' }
  switch (s.phase) {
    case 'new':
      if (s.prioritized) return { label: t.upNext, detail: t.upNextDetail, tone: 'accent' }
      return s.skipped ? { label: t.leftOut, detail: t.leftOutDetail, tone: 'muted' } : { label: t.notStarted, tone: 'muted' }
    case 'learning':
    case 'relearning':
    case 'review': {
      const knowledge = isTricky(s, settings) ? 'tricky' : isKnownWell(s, settings) ? 'known' : 'learning'
      return {
        label: { tricky: t.stillTricky, known: t.knownWell, learning: t.started }[knowledge],
        detail: s.due ? t.nextReview(s.phase === 'review' ? nextReview(s, had, settings, now) : fromNow(s.due, now)) : undefined,
        tone: knowledge === 'tricky' ? 'again' : 'good',
        knowledge,
      }
    }
  }
}

/** How each card of one note is doing (listen, say, practice); `onLearnNext` offers to line it up first, `onShowAgain` to bring back what he hid. */
export function NoteProgress({ status, talk, onLearnNext, onShowAgain }: { talk?: boolean; status: Partial<Record<CardKind, CardState>>; onLearnNext?: () => void; onShowAgain?: () => void }) {
  const t = useT('phrases').progress
  const [settings] = useSettings()
  const { deck } = useDeck()
  const now = Date.now()
  // One at a time: a phrase brought back before his first answer offers "Learn it next" in the same place, and the
  // second tap of a double tap mustn't press that too.
  const offer = onShowAgain ? { label: t.showAgain, run: onShowAgain } : onLearnNext && { label: talk ? t.learnTalkNext : t.learnItNext, run: onLearnNext }
  const tap = useTapGuard(offer?.label ?? '')
  const { listen, say } = status
  // Hidden before his first answer: the saying side stays away with it (scheduler, waitingForListen).
  const hidden = say?.phase === 'new' && listen?.phase === 'new' && listen.suspended
  // What daily study doesn't ask any more would say "Next review: now" for ever. Hidden, it has a row: that's what "Show again" is for.
  const rows = [
    { emoji: '🎧', title: t.understanding, state: listen },
    { emoji: '🗣️', title: t.saying, state: hidden ? { ...say, suspended: true } : say },
    { emoji: '💬', title: t.replying, state: status.reply },
    { emoji: '🎬', title: t.inScene, state: status.scene },
    { emoji: '🎙️', title: t.yourTurn, state: status.turn },
  ].filter((r): r is typeof r & { state: CardState } => !!r.state && (r.state.suspended || isDaily(deck ? getNote(deck, r.state.card.noteId) : undefined, r.state.card.kind)))
  if (rows.length === 0) return null
  const had = Object.values(status).flatMap((s) => s.history.flatMap((h) => (h.at <= now ? h.at : [])))

  return (
    <Card className="divide-y divide-line">
      {rows.map((r) => {
        const d = describe(r.state, had, settings, now, t)
        return (
          <div key={r.title} className="flex items-center gap-3 px-4 py-3.5">
            <span aria-hidden className="text-[20px]">
              {r.emoji}
            </span>
            {/* With big phone text the state goes under the words. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="flex-[1_1_6rem]">
                <div className="text-[15px] font-semibold">{r.title}</div>
                {d.detail && <div className="text-[13px] text-muted">{d.detail}</div>}
              </div>
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium', tones[d.tone].pill)}>
                {/* The same dot as on its row in the list. */}
                {d.knowledge ? <KnowledgeDot knowledge={d.knowledge} /> : <span aria-hidden className={cn('size-2 shrink-0 rounded-full', tones[d.tone].dot)} />}
                {d.label}
              </span>
            </div>
          </div>
        )
      })}
      {offer && (
        <button
          type="button"
          {...tap(offer.run)}
          className="flex min-h-12 w-full items-center justify-center px-4 text-[15px] font-semibold text-accent transition-colors hover:bg-accent-soft/50"
        >
          {offer.label}
        </button>
      )}
    </Card>
  )
}
