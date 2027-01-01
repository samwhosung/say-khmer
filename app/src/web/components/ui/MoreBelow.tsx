import { cn } from '../../lib/cn'

/** Last in a scrolling screen: what's longer than the screen fades out at its lower edge, so it shows that there is more. `low`: half as high, where every line counts. Not over
 * answers to tap that stay at that edge (Choices): they have a fade of their own. */
export const MoreBelow = ({ low }: { low?: boolean }) => <div aria-hidden data-fade className={cn('pointer-events-none sticky bottom-0 bg-linear-to-t from-bg to-transparent', low ? '-mt-4 h-4' : '-mt-8 h-8', '[main:has([data-answers])_&]:invisible low:landscape:[main:has([data-answers])_&]:visible')} />
