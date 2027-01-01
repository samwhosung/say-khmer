import { describe, expect, it } from 'vitest'
import type { Deck, Note } from '@shared/content'
import { otherAnswers, otherWays } from '@web/components/study/OtherWays'

// "Also works" on an answer card: who picked it decides.
const note = (id: string, r: string, more: Partial<Note> = {}) => ({ id, r, km: r, words: [], ...more }) as unknown as Note
const answers = { lead: { answers: 'what-work' } }
const question = note('what-work', 'tveu kaa ey?', { reply: { km: '', r: 'knyom tveu kaa on-laan', en: '', also: ['ngo', 'adult-off', 'online-too'] } })
const notes = [
  question,
  note('teach', 'knyom jea kru', answers),
  note('ngo', 'knyom tveu kaa nov ong-kaa', { topic: 'office' }),
  note('school', 'knyom bong-rien', { ...answers, topic: 'school' }),
  note('online-too', 'Knyom tveu kaa on-laan'),
]
const deck = { notes } as unknown as Deck

describe('other answers', () => {
  it('has the ones picked by hand first, from any topic, and the deck’s own only from his', () => {
    expect(otherAnswers(deck, question)).toEqual(['ngo', 'adult-off', 'online-too', 'teach'])
  })

  it('shows two at most: not the answer itself, nor what is switched off', () => {
    expect(otherWays(deck, otherAnswers(deck, question), question.reply!.r).map((n) => n.id)).toEqual(['ngo', 'teach'])
    expect(otherWays(deck, ['teach', 'ngo', 'school']).map((n) => n.id)).toEqual(['teach', 'ngo'])
  })
})
