import { useEffect, useRef } from 'react'
import type { Action, Answer } from '../ui/ActionBar'
import { isKeyboardControl, isTyping } from '../ui/keys'

/**
 * The keyboard, as on the study screen: Space or Enter for the big button (or the marked answer, otherwise the good one), 1 and 2 for
 * the two answers, u for Undo, r and s for the voice and the slow one. `off`: while a sheet is open the keys are the sheet's.
 */
export function useBarKeys(
  big: Action | null | undefined,
  answers?: readonly [Answer, Answer] | null,
  off = false,
  { undo, play }: { undo?: () => void; play?: (slow: boolean) => void } = {},
) {
  const now = useRef({ big, answers, off, undo, play })
  useEffect(() => {
    now.current = { big, answers, off, undo, play }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { big, answers, off, undo, play } = now.current
      if (off || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return
      const k = e.key.toLowerCase()
      if (k === ' ' || k === 'enter') {
        if (isKeyboardControl(e.target)) return // the focused button handles it
        e.preventDefault()
        ;(answers ? (answers.find((a) => a.marked) ?? answers[1]) : big)?.run()
      } else if (answers && (k === '1' || k === '2')) answers[k === '1' ? 0 : 1].run()
      else if (k === 'u') undo?.()
      else if (k === 'r' || k === 's') play?.(k === 's')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
