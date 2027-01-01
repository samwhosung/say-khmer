import { randomUUID } from 'node:crypto'
import { DEFAULT_SETTINGS, type StudyEvent } from '../../src/shared/api'
import { isDaily, noteAudio, practicePrereqs, type Deck } from '../../src/shared/content'
import type { BrowserContext, Page } from '@playwright/test'
import { deck, expect, noteById, ORIGIN, serverEvents, signUp, test, todayPractice } from './helpers'

// Practice cards (decisions/0009): "Answer them". A learner whose phrases were learned five days ago gets them; new phrases are
// off, so the session is only practice. And what left daily study: scenes, his part in a conversation, answers that rest.

const DAY = 86_400_000

const byPos = [...deck.notes].filter((n) => !n.adult && !n.topic).sort((a, b) => a.pos - b.pos)
/** The first answer card in study order whose answer is no phrase of its own. */
const reply = byPos.find((n) => n.practice?.reply !== undefined && isDaily(n, 'reply') && !n.reply?.noteId)!

/** Learned: introduced 5 days ago and answered on the two days after, so nothing is due today and practice has begun (it waits for three days of study). */
function learned(cardIds: string[]): StudyEvent[] {
  const t0 = Date.now() - 5 * DAY
  return cardIds.flatMap((cardId, i) =>
    [0, 10 * 60_000, DAY, 2 * DAY].map((d) => t0 + i * 1000 + d).map((at) => ({ id: randomUUID(), cardId, kind: 'review' as const, rating: 3 as const, at, deviceId: 'e2e-other' })),
  )
}

const audioLog = (page: Page) => {
  const heard: string[] = []
  page.on('request', (r) => {
    const m = r.url().match(/\/content\/audio\/(.+)$/)
    if (m) heard.push(m[1])
  })
  return heard
}

/** An account with these answers, no new phrases, on Today. */
async function learner(page: Page, context: BrowserContext, events: StudyEvent[]) {
  await signUp(page)
  const res = await context.request.post(`${ORIGIN}/api/sync`, {
    data: { since: 0, events, settings: { value: { ...DEFAULT_SETTINGS, minutesPerDay: 0, newPerDay: 0 }, updatedAt: Date.now() } },
    headers: { Origin: ORIGIN },
  })
  expect(res.ok()).toBe(true)
  await page.reload()
}

test('Answer them: what they say is the cue, and any answer that works counts', async ({ page, context }) => {
  await learner(page, context, learned(practicePrereqs(reply, 'reply', noteById)))
  await expect.poll(() => todayPractice(page)).toBe(1)
  // In the words for everything he has met before.
  await expect(page.getByRole('main').locator('section[data-new]')).toContainText('1 phrase to review')
  const heard = audioLog(page)
  await page.getByRole('button', { name: /^(Let’s go|Start|Continue)$/ }).click()
  await expect(page).toHaveURL(/\/study$/)

  await expect(page.locator('[data-task]')).toHaveAttribute('data-task', 'reply')
  // The first time, the card explains itself.
  await expect(page.getByText(/^Someone says this to you\. Don’t translate it/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Answer them/ })).toBeVisible()
  // What they said plays; no English on the front until he asks.
  await expect.poll(() => heard).toContain(noteAudio(reply, 'reply').audio)
  await expect(page.getByText(reply.en, { exact: true })).toBeHidden()
  // What they said on the left, his own bubble still empty on the right: not the middle of a listen card (0024).
  const [theirs, his] = await Promise.all(['.their-bubble', '.their-bubble ~ *, :has(> .their-bubble) + *'].map((s) => page.getByRole('main').locator(s).last().boundingBox()))
  expect(his!.y).toBeGreaterThanOrEqual(theirs!.y + theirs!.height)
  expect(his!.x).toBeGreaterThan(theirs!.x + 24)
  await page.getByRole('button', { name: 'Show what they said' }).click()
  await expect(page.getByText(reply.r, { exact: true })).toBeVisible()
  // The button is gone: the focus is on what came in its place, and a screen reader reads it.
  expect(await page.evaluate(() => document.activeElement?.textContent)).toContain(reply.r)
  await page.getByRole('button', { name: /^Show (the meaning|the Khmer|one answer)/ }).click()
  await expect(page.getByText('You could say')).toBeVisible()
  await expect(page.getByText(reply.reply!.r, { exact: true }).first()).toBeVisible()
  await expect.poll(() => heard).toContain(reply.reply!.audio)
  // He peeked: Space is the honest Not yet.
  await page.keyboard.press('Space')
  await expect(page.getByText('1 phrase reviewed')).toBeVisible()

  // An ordinary review event; he peeked, so it was answered Not yet. (Leaving sends it.)
  await page.goto('/')
  await expect.poll(async () => (await serverEvents(context)).filter((e) => e.cardId.endsWith(':reply')).map((e) => [e.cardId, e.rating])).toEqual([[`${reply.id}:reply`, 1]])
})

/** `n` of each kind that left, on phrases that share nothing, and the deck in which those answers rest. */
function gone(n: number) {
  const scenes = byPos.filter((x) => x.practice?.scene !== undefined && x.practice.reply === undefined).slice(0, n)
  const turns = byPos.filter((x) => x.practice?.turn !== undefined).slice(0, n)
  const resting = byPos.filter((x) => x.practice?.reply !== undefined && x.id !== reply.id).slice(0, n)
  const rest = new Set(resting.map((x) => x.id))
  const changed: Deck = { ...deck, version: 'e2e-rest', notes: deck.notes.map((x) => (rest.has(x.id) ? { ...x, reply: { ...x.reply!, rest: true } } : x)) }
  const cards = [...scenes.map((x) => `${x.id}:scene`), ...turns.map((x) => `${x.id}:turn`), ...resting.map((x) => `${x.id}:reply`)]
  return { scene: scenes[0], turn: turns[0], resting: resting[0], cards, deck: changed }
}

test('whoever has begun scenes, turns and answers that rest now is asked none of them, and every screen counts the same', async ({ page, context }) => {
  const left = gone(12)
  await context.route('**/content/deck.json', (r) => r.fulfill({ json: left.deck }))
  // Three phrases that are due, and 36 cards that would be.
  const due = byPos.filter((n) => n.dir.includes('S') && !n.practice && !n.lines).slice(0, 3)
  const long = (cardId: string, days: number[]): StudyEvent[] => days.map((d) => ({ id: randomUUID(), cardId, kind: 'review', rating: 3, at: Date.now() - d * DAY, deviceId: 'e2e-other' }))
  await learner(page, context, [...due.flatMap((n) => long(`${n.id}:say`, [30, 29, 27])), ...left.cards.flatMap((id) => long(id, [25, 23]))])
  const session = page.getByRole('main').locator('section[data-new]')
  await expect(session).toContainText('3 phrases to review')
  expect(await session.evaluate((e: HTMLElement) => ({ ...e.dataset }))).toMatchObject({ new: '0', learning: '0', due: '3', practice: '0' })

  // An old link to "practice more" opens today's session.
  await page.goto('/study?mode=practice')
  const bar = page.locator('footer').getByRole('button')
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('[data-task]')).toHaveAttribute('data-task', 'say')
    await bar.filter({ hasText: /^Show the Khmer/ }).click()
    await bar.filter({ hasText: /^Got it/ }).click()
  }
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  await expect(page.getByText(/^3 phrases reviewed · /)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Practice/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'All done for today' })).toBeVisible()
  // What he did isn't lost: it's in the number in Stats.
  await page.getByRole('link', { name: 'Stats', exact: true }).click()
  await expect(page.getByText('36 situations answered')).toBeVisible()
})

test('a scene, a turn or a resting answer he hid can be shown again; otherwise the phrase’s page doesn’t speak of it', async ({ page, context }) => {
  const left = gone(1)
  await context.route('**/content/deck.json', (r) => r.fulfill({ json: left.deck }))
  await learner(page, context, left.cards.flatMap((id) => learned([id])))
  const again = page.getByRole('button', { name: 'Show it again' })
  for (const [note, kind, row] of [[left.scene, 'scene', 'In a situation'], [left.turn, 'turn', 'Your turn in it'], [left.resting, 'reply', 'Answering it']] as const) {
    await page.goto(`/phrases/${note.id}`)
    const title = page.getByRole('main').getByText(row, { exact: true })
    await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible()
    await expect(title, `${kind}, not hidden`).toHaveCount(0)
    await expect(again).toHaveCount(0)
    const hide: StudyEvent = { id: randomUUID(), cardId: `${note.id}:${kind}`, kind: 'suspend', at: Date.now(), deviceId: 'e2e-other' }
    await context.request.post(`${ORIGIN}/api/sync`, { data: { since: 0, events: [hide] }, headers: { Origin: ORIGIN } })
    await page.reload()
    await expect(title, `${kind}, hidden`).toBeVisible()
    await again.click()
    await expect(title).toHaveCount(0)
    await expect(again).toHaveCount(0)
  }
})

test('Settings: questions to answer a day, and 0 turns them off', async ({ page, context }) => {
  await learner(page, context, learned(practicePrereqs(reply, 'reply', noteById)))
  await expect.poll(() => todayPractice(page)).toBe(1)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const stepper = page.getByRole('group', { name: 'New questions to answer a day, at most' })
  await expect(stepper.locator('output')).toHaveText('5')
  for (let i = 0; i < 5; i++) await stepper.getByRole('button').first().click()
  await expect(stepper.locator('output')).toHaveText('0')
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect.poll(() => todayPractice(page)).toBe(0)
})
