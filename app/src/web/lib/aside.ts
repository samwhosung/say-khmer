// What to say, without what's only about it. On a say front only the words to be said stand in quotation marks.

export interface Said {
  /** The words themselves. */
  say: string
  /** Another way to put it: "hello" of "Hi / hello". */
  or?: string
  /** What stood in brackets at the end: "your yes, men say it". */
  about?: string
}

/** Takes a meaning apart. Brackets in the middle of it stay, and so does a slash inside a word ("បាទ/ចាស"): what's left has to be a whole sentence. */
export function asideOf(meaning: string): Said {
  const [, words = meaning, about, end = ''] = /^(.*[^\s(])\s*\(([^()]+)\)\s*([.!?…។៕]*)$/.exec(meaning) ?? []
  const [say, ...others] = words.split(' / ')
  return { say: say + end, ...(others.length > 0 && { or: others.join(' / ') }), ...(about && { about }) }
}
