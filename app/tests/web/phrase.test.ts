import 'fake-indexeddb/auto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Deck, Note, Segment } from '@shared/content'
import { Phrase, phraseOf, replyOf } from '@web/components/Phrase'
import { RomanText } from '@web/components/RomanText'
import { chipsOf, endsSelection, tapPhrase, wordClip, WordPlace } from '@web/components/word/tap'
import { meanings } from '@web/components/word/WordSheet'
import { deckStore } from '@web/lib/content'
import { createStore } from '@web/lib/store'
import { deck as fixture } from './fixtures/deck'

// Drawn without a browser: what a store holds now is all there is.
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useSyncExternalStore: (_: unknown, now: () => unknown) => now() }))

const te = { km: 'ទេ', r: 'te', g: 'no / not / ?', audio: 'te-f.mp3', audioM: 'te-m.mp3' }
const nov = { km: 'នៅ', r: 'nov', g: 'at / still / yet', audio: 'nov-f.mp3', audioM: 'nov-m.mp3' }
const deck: Deck = { ...fixture, lexicon: { ...fixture.lexicon, [te.km]: te, [nov.km]: nov } }
const notYet = [
  { km: nov.km, r: 'nov', g: 'still' },
  { km: te.km, r: 'te', g: '(not)' },
]

afterEach(() => {
  deckStore.set({ deck: null, error: null })
  vi.unstubAllGlobals()
})

describe('a tap on a phrase', () => {
  it('opens and plays it, closes it silently, and leaves one open at a time', () => {
    const opened = createStore<string | null>(null)
    const play = vi.fn()
    tapPhrase(opened, 'a', play)
    expect([opened.get(), play.mock.calls.length]).toEqual(['a', 1])
    tapPhrase(opened, 'b', play)
    expect([opened.get(), play.mock.calls.length]).toEqual(['b', 2])
    tapPhrase(opened, 'b', play)
    expect([opened.get(), play.mock.calls.length]).toEqual([null, 2])
  })

  it('plays every time where there is nothing to open, and closes nothing', () => {
    const opened = createStore<string | null>('a')
    const play = vi.fn()
    tapPhrase(opened, null, play)
    tapPhrase(opened, null, play)
    expect([opened.get(), play.mock.calls.length]).toEqual(['a', 2])
  })

  it('does nothing when it only ends a selection in it', () => {
    const inside = {} as Node
    const button = { contains: (n: unknown) => n === inside } as unknown as Element
    const select = (text: string, anchorNode: Node) => vi.stubGlobal('window', { getSelection: () => ({ toString: () => text, anchorNode }) })
    select('nov te', inside)
    expect(endsSelection({ detail: 1, currentTarget: button })).toBe(true)
    // Enter on a phrase with something selected still opens it, and so does a tap on what was selected before.
    expect(endsSelection({ detail: 0, currentTarget: button })).toBe(false)
    expect(endsSelection({ detail: 1, currentTarget: button }, 'nov te')).toBe(false)
    select('nov te', {} as Node)
    expect(endsSelection({ detail: 1, currentTarget: button })).toBe(false)
    select('', inside)
    expect(endsSelection({ detail: 1, currentTarget: button })).toBe(false)
  })
})

describe('the words of a phrase', () => {
  it('are its own, or the lexicon’s where it is one word', () => {
    expect(chipsOf(deck, { km: 'នៅទេ', r: 'nov te', words: notYet })).toBe(notYet)
    expect(chipsOf(deck, { km: 'ទេ?', r: 'te?', words: [] })).toEqual([{ km: 'ទេ', r: 'te', g: 'no / not / ?' }])
    const english: Deck = { ...deck, course: 'en', lexicon: { 'can i get': { km: 'can i get', r: 'can I get', g: 'សុំ' } } }
    expect(chipsOf(english, { km: 'សុំ', r: 'Can I get…' }).map((w) => w.km)).toEqual(['can i get'])
  })

  it('are none in a deck that doesn’t say', () => {
    expect(chipsOf(deck, { km: 'នៅទេ', r: 'nov te' })).toEqual([])
    expect(chipsOf(deck, { km: 'constructor', r: 'constructor' })).toEqual([])
  })
})

describe('the word’s sheet says first what the word means here', () => {
  it('then what else it can mean', () => {
    expect(meanings('no / not / ?', '(not)')).toEqual({ here: '(not)', also: ['no', '?'] })
    expect(meanings('at / still / yet', 'yet?')).toEqual({ here: 'yet?', also: ['at', 'still'] })
    expect(meanings('no / not / ?', '?')).toEqual({ here: '?', also: ['no', 'not'] })
    expect(meanings('separate', 'cut off')).toEqual({ here: 'cut off', also: ['separate'] })
  })

  it('and not twice the same', () => {
    expect(meanings('name', '(your) name')).toEqual({ here: '(your) name', also: [] })
    // Nothing known about here: only the lexicon's.
    expect(meanings('no / not / ?', 'no / not / ?')).toEqual({ also: ['no', 'not', '?'] })
    expect(meanings('no / not / ?', undefined)).toEqual({ also: ['no', 'not', '?'] })
    expect(meanings(undefined, 'still')).toEqual({ here: 'still', also: [] })
  })
})

describe('whose voice', () => {
  const note = (n: Partial<Note>): Note => ({ ...fixture.notes[0], spk: 'm', audio: 'hers.mp3', sayAudio: 'his.mp3', ...n })

  it('a phrase is said in, its words are too', () => {
    deckStore.set({ deck, error: null })
    expect(phraseOf(note({}), 'listen').spk).toBe('f') // a man hears it from a woman
    expect(phraseOf(note({}), 'say').spk).toBeUndefined() // his own
    expect(phraseOf(note({ sayAudio: 'hers.mp3' }), 'listen').spk).toBeUndefined()
    expect(phraseOf(note({ sayAudio: undefined, spk: 'm' }), 'listen').spk).toBe('m')
    deckStore.set({ deck: { ...deck, learner: 'woman' }, error: null })
    expect(phraseOf(note({}), 'listen').spk).toBe('m')
  })

  it('is the learner’s own where nobody else says it', () => {
    expect(wordClip(deck, { km: te.km })).toBe('te-m.mp3')
    expect(wordClip({ ...deck, learner: 'woman' }, { km: te.km })).toBe('te-f.mp3')
    expect(wordClip(deck, { km: te.km, spk: 'f' })).toBe('te-f.mp3')
    expect(wordClip(deck, { km: 'ទៅ', spk: 'f' })).toBeUndefined()
  })

  it('an answer comes with all the deck has of it', () => {
    const reply = { km: 'នៅទេ', r: 'nov te', en: 'Not yet', audio: 'a.mp3', audioSlow: 'as.mp3', words: notYet, noteId: 'not-yet' }
    expect(replyOf(note({ reply }))).toEqual({ ...reply, spk: undefined })
    expect(replyOf(note({ reply: { ...reply, by: 'them' } }))?.spk).toBe('f')
    expect(replyOf(note({ reply: undefined }))).toBeNull()
  })
})

describe('on the page', () => {
  const sheet = { open: () => {}, leaves: false }
  const html = (el: React.ReactElement, place: typeof sheet | null = sheet) => {
    deckStore.set({ deck, error: null })
    return renderToStaticMarkup(createElement(WordPlace.Provider, { value: place }, el))
  }

  it('a phrase is a closed button with a dotted line, and its play button says what it plays', () => {
    const out = html(createElement(Phrase, { of: { km: 'នៅទេ', r: 'nov te', en: 'Not yet', audio: 'a.mp3', words: notYet }, whose: 'theirs' }))
    expect(out).toContain('aria-expanded="false"')
    expect(out).toContain('Play “nov te”')
    expect(out.match(/decoration-dotted/g)).toHaveLength(2) // on each word
    expect(out).not.toContain('(not)') // closed
  })

  const bit = (more: object): Segment[] => [{ t: 'Say ' }, { km: 'នៅទេ', r: 'nov te', audio: 'a.mp3', ...more }, { t: '.' }]

  it('a bit of a note opens where its words are known, and only plays in an older deck', () => {
    expect(html(createElement(RomanText, { segments: bit({ words: notYet }) }))).toMatch(/aria-expanded="false".*decoration-dotted/)
    const older = html(createElement(RomanText, { segments: bit({}) }))
    expect(older).toContain('Hear “nov te”')
    expect(older).not.toContain('decoration-dotted')
  })

  it('one word in a note opens its sheet, where the screen has one', () => {
    const segments: Segment[] = [{ t: 'The ' }, { km: 'ទេ', r: 'te', audio: 'te-f.mp3' }]
    expect(html(createElement(RomanText, { segments }))).toContain('aria-haspopup="dialog"')
    expect(html(createElement(RomanText, { segments }), null)).toContain('Hear “te”')
  })
})
