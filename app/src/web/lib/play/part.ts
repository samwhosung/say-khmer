// Your part: the conversations he has met, with him in his role.
import { isDialogue, type Deck, type Dialogue, type Note } from '@shared/content'
import type { TurnStep } from '../studySession'
import type { Met } from './met'

/** Whether a conversation has a role for him: it has a your-turn card (the deck leaves a few out on purpose). */
export const hasPart = (n: Note): n is Dialogue => isDialogue(n) && n.practice?.turn !== undefined && n.lines.some((l) => l.you)

export const conversations = (deck: Deck, met: Met): Dialogue[] => deck.notes.filter(hasPart).filter((n) => met.notes.has(n.id))

/** Ones that haven't come up lately first, in their order; then the one longest ago. */
export const freshest = (all: Dialogue[], used: readonly string[]): Dialogue[] => all.sort((a, b) => used.lastIndexOf(a.id) - used.lastIndexOf(b.id))

/** The list in its two halves: what he hasn't played yet, in the deck's order, and what he has, the one longest ago first. */
export function partList(deck: Deck, met: Met, used: readonly string[]): { notPlayed: Dialogue[]; played: Dialogue[] } {
  const all = freshest(conversations(deck, met), used)
  const once = new Set(used)
  return { notPlayed: all.filter((n) => !once.has(n.id)), played: all.filter((n) => once.has(n.id)) }
}

/** What "Next conversation" plays: the one after this in the list that hasn't come up lately, else the one longest ago. */
export function nextConversation(deck: Deck, met: Met, id: string, used: readonly string[]): Dialogue | undefined {
  const all = conversations(deck, met)
  const at = all.findIndex((n) => n.id === id)
  return freshest([...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))], used)[0]
}

/** One conversation is a full round. */
export const readyPart = (deck: Deck, met: Met): boolean => conversations(deck, met).length > 0

/** His lines that are out at this point of a talk: where they stand in it. One counts from the moment it's shown. */
export function saidLines({ lines }: Dialogue, step: TurnStep | null): number[] {
  const to = !step ? 0 : step.mode === 'done' ? lines.length : step.mode === 'model' ? step.at + 1 : step.at
  return lines.flatMap((l, i) => (l.you && i < to ? [i] : []))
}
