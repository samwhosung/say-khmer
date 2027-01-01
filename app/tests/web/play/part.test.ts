import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Deck, Dialogue, Note } from '@shared/content'
import { ConversationFront } from '@web/components/play/ConversationFront'
import { taskOf } from '@web/components/study/TaskHead'
import { deckStore } from '@web/lib/content'
import type { Met } from '@web/lib/play/met'
import { hasPart, partList, saidLines } from '@web/lib/play/part'
import { deck as fixture, dialogue } from '../fixtures/deck'

// Drawn without a browser: what a store holds now is all there is.
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useSyncExternalStore: (_: unknown, now: () => unknown) => now() }))

afterEach(() => deckStore.set({ deck: null, error: null }))

const met = (ids: string[]): Met => ({ seen: new Set(ids), known: new Set(ids), notes: new Set(ids), words: new Set(), hidden: new Set() })
const talk = (id: string, who = ['them', 'you', 'them', 'you', 'them']): Dialogue =>
  ({ ...dialogue, id, practice: { turn: 11 }, lines: who.map((w) => ({ ...dialogue.lines![0], who: w, ...(w === 'you' && { you: true }) })) }) as Dialogue

describe('the list of Your part', () => {
  const notes: Note[] = ['dlg-a', 'dlg-b', 'dlg-c', 'dlg-d'].map((id) => talk(id))
  const list = (used: string[], ids = notes.map((n) => n.id)) => {
    const { notPlayed, played } = partList({ ...fixture, notes }, met(ids), used)
    return [notPlayed.map((n) => n.id), played.map((n) => n.id)]
  }

  it('has what he hasn’t played in the deck’s order, then what he has, longest ago first', () => {
    expect(list([])).toEqual([['dlg-a', 'dlg-b', 'dlg-c', 'dlg-d'], []])
    expect(list(['dlg-c', 'dlg-a'])).toEqual([['dlg-b', 'dlg-d'], ['dlg-c', 'dlg-a']])
    expect(list(['dlg-d', 'dlg-c', 'dlg-b', 'dlg-a'])).toEqual([[], ['dlg-d', 'dlg-c', 'dlg-b', 'dlg-a']])
  })

  it('leaves out one he hasn’t met, also when he has played it from its own page', () => {
    expect(list(['dlg-b', 'dlg-a'], ['dlg-a', 'dlg-c'])).toEqual([['dlg-c'], ['dlg-a']])
  })
})

describe('how far a talk is', () => {
  it('counts a line of his from the moment it’s shown', () => {
    const t = talk('dlg-a')
    expect(saidLines(t, null)).toEqual([])
    expect(saidLines(t, { mode: 'idle', at: 0 })).toEqual([])
    expect(saidLines(t, { mode: 'yours', at: 1 })).toEqual([])
    expect(saidLines(t, { mode: 'model', at: 1 })).toEqual([1])
    expect(saidLines(t, { mode: 'playing', at: 2, to: 3 })).toEqual([1])
    expect(saidLines(t, { mode: 'yours', at: 3 })).toEqual([1])
    expect(saidLines(t, { mode: 'done' })).toEqual([1, 3])
  })
})

describe('the built conversations', () => {
  const built = (file: string) => {
    try {
      return JSON.parse(readFileSync(new URL(`../../../content/${file}`, import.meta.url), 'utf8')) as Deck
    } catch {
      return null // not built here
    }
  }

  it.each(['deck.json', 'deck-woman.json', 'deck-en.json'].map((f) => [f, built(f)] as const).filter((x) => x[1]))('%s: each can be played from its start and at every turn of his', (_, deck) => {
    deckStore.set({ deck, error: null })
    const nothing = () => {}
    const talks = deck!.notes.filter(hasPart)
    expect(talks.length).toBeGreaterThan(100)
    for (const note of talks) {
      const his = saidLines(note, { mode: 'done' })
      for (const from of [undefined, ...his]) {
        const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ConversationFront, { deck: deck!, note, from, onStep: nothing, onAction: nothing, onDone: nothing })))
        expect(html, note.id).toContain('data-talk')
        // By ear only: a drawing would show what they say.
        expect(html, note.id).not.toContain('<svg data-art')
        if (from === undefined) continue
        // Every line before it that he has answered, or said, is a phrase to open.
        const open = his.filter((i) => i < from).at(-1)
        expect(html.match(/aria-expanded="false"/g)?.length ?? 0, note.id).toBe(open === undefined ? 0 : open + 1)
        // Solid only where the words are his own.
        expect(taskOf(note, 'turn', { mode: 'yours', at: from })).toBe(note.lines[from].cue ? 'turn' : 'turnSay')
      }
    }
  })
})
