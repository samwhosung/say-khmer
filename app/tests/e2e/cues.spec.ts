import { randomUUID } from 'node:crypto'
import { DEFAULT_SETTINGS, type StudyEvent } from '../../src/shared/api'
import { face, type Note } from '../../src/shared/content'
import { asideOf } from '../../src/web/lib/aside'
import { deck, deckEn, expect, noteById, ORIGIN, signUp, test, todayCounts } from './helpers'

// Card cues (decisions/0010): the line is part of the question, right above the prompt, and a
// Say front only gets one where it decides the Khmer. An answer shows what was said to him, as plain text (decisions/0026).

const DAY = 86_400_000
const sayNotes = deck.notes.filter((n) => n.dir.includes('S') && !n.lines)
/** An answer: tiny-bit if it still is one, else the first. */
const answer = sayNotes.find((n) => n.id === 'tiny-bit' && n.lead?.answers) ?? sayNotes.find((n) => n.lead?.answers)!
/** A Say card with nothing above its English. */
const plain = sayNotes.find((n) => n.lead && !n.lead.say && !n.lead.answers && n.id !== answer.id)!

/** One Good answer a month ago: due today. */
const dueSay = (n: Note): StudyEvent => ({ id: randomUUID(), cardId: `${n.id}:say`, kind: 'review', rating: 3, at: Date.now() - 30 * DAY, deviceId: 'e2e-other' })

test('Say fronts: an answer shows what was said to him, right above the English; a plain one shows only the English', async ({ page, context }) => {
  expect(answer && plain, 'the built deck has an answer and a plain Say card').toBeTruthy()
  const question = noteById(answer.lead!.answers!)
  await signUp(page)
  const res = await context.request.post(`${ORIGIN}/api/sync`, {
    data: { since: 0, events: [dueSay(answer), dueSay(plain)], settings: { value: { ...DEFAULT_SETTINGS, minutesPerDay: 0, newPerDay: 0, practicePerDay: 0 }, updatedAt: Date.now() } },
    headers: { Origin: ORIGIN },
  })
  expect(res.ok()).toBe(true)
  await page.reload()
  // The two due cards and newPerDay 0 have synced (before that, Today offers new cards).
  await expect.poll(() => todayCounts(page)).toEqual({ new: 0, learning: 2, due: 0 })
  await page.getByRole('button', { name: /^(Let’s go|Start|Continue)$/ }).click()
  await expect(page).toHaveURL(/\/study$/)

  const main = page.getByRole('main')
  const seen = new Set<string>()
  for (let i = 0; i < 2; i++) {
    await expect(page.getByRole('button', { name: /^Show (the meaning|the Khmer|one answer)/ })).toBeVisible()
    if (await main.getByText(asideOf(answer.en).say, { exact: true }).isVisible()) {
      seen.add('answer')
      await expect(main.getByText(`They say: ${question.en}`, { exact: true })).toBeVisible()
      await expect(main.locator('.their-bubble')).toHaveCount(0)
      if (answer.lead!.say) await expect(main.getByText(answer.lead!.say, { exact: true })).toBeVisible()
      // Part of the question: the cue ends just above the prompt (its drawing, then the English), not at the top of the screen.
      const cue = (await main.locator('[data-cue], [data-said]').last().boundingBox())!
      const prompt = (await main.locator('[data-art]:visible').or(main.getByText(asideOf(answer.en).say, { exact: true })).first().boundingBox())!
      expect(prompt.y - (cue.y + cue.height)).toBeGreaterThanOrEqual(0)
      expect(prompt.y - (cue.y + cue.height)).toBeLessThan(48)
    } else {
      await expect(main.getByText(asideOf(plain.en).say, { exact: true })).toBeVisible()
      seen.add('plain')
      await expect(main.locator('[data-cue]')).toHaveCount(0)
      await expect(main.locator('[data-said]')).toHaveCount(0)
    }
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: /^Got it/ })).toBeVisible()
    // The line stays on top. The question is in the box now, with its Khmer, its sound and its words.
    if (await main.getByRole('button', { name: question.r, exact: true }).isVisible()) {
      await expect(main.getByText('They say', { exact: true })).toBeVisible()
      if (answer.lead!.say) await expect(main.locator('[data-cue]').first()).toHaveText(answer.lead!.say)
      seen.add('answered')
    }
    await page.getByRole('button', { name: /^Got it/ }).click()
  }
  expect([...seen].sort()).toEqual(['answer', 'answered', 'plain'])

  // The phrase page says which question it answers, and links to it.
  await page.goto(`/phrases/${answer.id}`)
  const way = page.getByRole('link', { name: `Answers “${question.en}”` })
  expect((await way.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await way.click()
  await expect(page).toHaveURL(new RegExp(`/phrases/${question.id}$`))
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/phrases/${answer.id}$`))
})

test('Say English: every Say note gets its line, unless it says nothing, and answers their question, in Khmer', () => {
  for (const n of deckEn.notes.filter((n) => n.dir.includes('S'))) {
    expect(n.lead?.say || n.lead?.bare, n.id).toBeTruthy()
    if (n.lead?.answers) expect(face('en', deckEn.notes.find((q) => q.id === n.lead!.answers)!).meaning).toMatch(/[ក-៿]/)
  }
})
