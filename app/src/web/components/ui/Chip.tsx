import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

/** Selectable pill, e.g. theme filters. 36 px tall, 44 to the finger (a scrolling row needs 4 px of padding for it). */
export function ToggleChip({
  selected,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      {...rest}
      // One of a group of radios says it with aria-checked.
      aria-pressed={rest.role ? undefined : selected}
      className={cn(
        'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 after:absolute after:inset-x-0 after:-inset-y-1 text-[14px] font-medium transition-colors duration-150',
        selected ? 'bg-fg text-bg' : 'bg-surface-2 text-fg hover:bg-line',
        className,
      )}
    >
      {children}
    </button>
  )
}
