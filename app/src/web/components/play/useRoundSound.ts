import { useEffect } from 'react'
import { prefetch, stopAudio } from '../../lib/audio'

/**
 * A round's clips, fetched when it starts, so it goes on without a connection; silence when it's left. Pass all it can play, the slow
 * ones too, in the order he needs them (soundsOf in packClips.ts does it for cards), and the same array while the round lasts.
 */
export function useRoundSound(files: readonly string[]) {
  useEffect(() => prefetch([...files]), [files])
  useEffect(() => stopAudio, [])
}
