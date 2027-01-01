import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { rememberWord, WordPlace, type TappedWord } from './tap'
import { WordSheet } from './WordSheet'

export { useWord } from './tap'

/**
 * Holds the sheet of a word tapped anywhere in it. `leaves={false}` in study and in a round: nothing in the sheet leads away, and the
 * address stays as it is. `onOpen`: the screen's keys are the sheet's while it's open.
 */
export function WordHost({ leaves, onOpen, children }: { leaves: boolean; onOpen?: (open: boolean) => void; children: ReactNode }) {
  const [word, setWord] = useState<TappedWord | null>(null)
  const open = useCallback(
    (w: TappedWord) => {
      setWord(w)
      onOpen?.(true)
    },
    [onOpen],
  )
  const close = useCallback(() => {
    setWord(null)
    onOpen?.(false)
  }, [onOpen])
  return (
    <WordPlace.Provider value={useMemo(() => ({ open, leaves }), [open, leaves])}>
      {children}
      <WordSheet km={word?.km ?? null} tapped={word} leaves={leaves} onClose={close} />
    </WordPlace.Provider>
  )
}

/** For a page that keeps the open word in its address (`?word=`, useSheetParam) and shows the WordSheet itself: it only says how to open one. */
export function WordInAddress({ open, children }: { open: (km: string) => void; children: ReactNode }) {
  const place = useMemo(
    () => ({
      open: (w: TappedWord) => {
        rememberWord(w)
        open(w.km)
      },
      leaves: true,
    }),
    [open],
  )
  return <WordPlace.Provider value={place}>{children}</WordPlace.Provider>
}
