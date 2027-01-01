import { describe, expect, it } from 'vitest'
import { asideOf } from '@web/lib/aside'

describe('asideOf: only what is to be said stands in quotation marks', () => {
  it.each([
    ['Yes (your yes, men say it)', { say: 'Yes', about: 'your yes, men say it' }],
    ['It’s so hot! (the weather)', { say: 'It’s so hot!', about: 'the weather' }],
    ['I don’t know (that).', { say: 'I don’t know.', about: 'that' }],
    ['Hi / hello', { say: 'Hi', or: 'hello' }],
    ['Hat / cap / helmet', { say: 'Hat', or: 'cap / helmet' }],
    ['Baby / little one (pet name)', { say: 'Baby', or: 'little one', about: 'pet name' }],
    ['មួយ (1)', { say: 'មួយ', about: '1' }],
  ])('%s', (meaning, parts) => expect(asideOf(meaning)).toEqual(parts))

  it('leaves alone what can’t be taken apart', () => {
    for (const whole of ['How much is it?', 'បាទ/ចាស យក', 'សង្សារខ្ញុំ (ប្រុស) មកពីអូស្ត្រាលី', '(nothing)', '']) expect(asideOf(whole)).toEqual({ say: whole })
  })
})
