import type { Page } from '@playwright/test'
import type { DrillPrice } from '../../src/shared/content'
import { deck, deckEn, escapeRe, expect, firstNumbers, ORIGIN, seedAnswers, start, storedEvents, test } from './helpers'

const prices = new Map([...(deck.drill?.prices ?? []), ...(deckEn.drill?.prices ?? [])].map((p) => [p.id, p]))
const answers = (page: Page) => page.getByRole('group', { name: 'Answers' })
const footer = (page: Page) => page.locator('footer')
const words = (page: Page) => page.getByRole('main').getByRole('group', { name: 'Words' })

/** The price this question is about (the screen marks it for tests; he only hears it, or sees only the amount). */
async function current(page: Page, n: number, of = 10): Promise<DrillPrice> {
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', `${n - 1} / ${of}`)
  return prices.get((await page.locator('[data-price]').getAttribute('data-price'))!)!
}
/** What the player starts, not what it fetches: a clip may be there already. */
const watchPlayer = (page: Page) =>
  page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      document.documentElement.dataset.played = this.src
      return play.call(this)
    }
  })
const played = (page: Page, file: string) => expect(page.locator('html')).toHaveAttribute('data-played', new RegExp(`/${escapeRe(file)}$`))
/** Its words stand there, in order, each with what it says. */
const saysWords = async (page: Page, price: DrillPrice) => expect(words(page).getByRole('button')).toHaveText(price.words!.map((w) => `${w.r}${w.g}`))

/** Hear one, tap the right answer or a wrong one, and go on. */
async function hear(page: Page, n: number, right: boolean, of = 10) {
  const price = await current(page, n, of)
  const choice = right ? answers(page).getByRole('button', { name: price.display, exact: true }) : answers(page).getByRole('button').filter({ hasNotText: price.display }).first()
  await choice.click()
  await footer(page).getByRole('button', { name: 'Next' }).click()
  return price
}
async function say(page: Page, n: number, had: boolean, of = 10) {
  const price = await current(page, n, of)
  await footer(page).getByRole('button', { name: 'Show the Khmer' }).click()
  await footer(page).getByRole('button', { name: had ? 'Got it' : 'Not yet' }).click()
  return price
}

test.beforeAll(() => {
  expect(deck.drill!.prices.length, 'deck.json has drill.prices').toBeGreaterThanOrEqual(150)
})

test('Prices: hear five, each picked from four, then say the same five; the words of each, the missed ones once, nothing logged', async ({ page }) => {
  await watchPlayer(page)
  await start(page)
  // Not before he has met the words of ten amounts.
  await seedAnswers(page, firstNumbers.slice(0, 5))
  await expect(page.getByRole('link', { name: 'Heading out', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Prices', exact: true })).toHaveCount(0)
  await seedAnswers(page, firstNumbers.slice(5))
  const before = await storedEvents(page)
  await page.getByRole('link', { name: 'Prices', exact: true }).click()
  await expect(page).toHaveURL(/\/drill\/prices$/)

  // The first plays by itself. Nothing gives it away before he answers.
  let price = await current(page, 1)
  await played(page, price.audio)
  await expect(page.locator('[data-task=listen]')).toContainText('What price did you hear?')
  await expect(page.getByText(price.ctx)).toBeVisible()
  await expect(answers(page).getByRole('button')).toHaveCount(4)
  await expect(page.getByText(price.r, { exact: true })).toHaveCount(0)
  await expect(words(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Flag this price' })).toHaveCount(0)
  await page.getByRole('button', { name: 'slow' }).click()
  await played(page, price.audioSlow)

  // Wrong: where he tapped and where it was, and which word said what. The amounts stay under his finger.
  const wrong = answers(page).getByRole('button').filter({ hasNotText: price.display }).first()
  const wrongText = (await wrong.textContent())!
  const place = await wrong.boundingBox()
  await wrong.click()
  await expect(answers(page).getByRole('button', { name: `${wrongText} (your answer)` })).toBeVisible()
  await expect(answers(page).getByRole('button', { name: `${price.display} (right answer)` })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`It was ${price.display}`)
  await expect(page.getByRole('main').getByText(price.km, { exact: true })).toBeVisible()
  await saysWords(page, price)
  await expect(words(page)).toBeInViewport({ ratio: 1 })
  expect(Math.abs((await answers(page).getByRole('button', { name: wrongText }).boundingBox())!.y - place!.y)).toBeLessThan(2)
  // It was right or wrong by itself: nothing to take back.
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await footer(page).getByRole('button', { name: 'Next' }).click()
  const heard = [price]

  // By keyboard: the number of the answer, then Space.
  price = await current(page, 2)
  await played(page, price.audio)
  await page.keyboard.press(String((await answers(page).getByRole('button').allTextContents()).indexOf(price.display) + 1))
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Right!')
  await saysWords(page, price)
  await page.waitForTimeout(400) // keys meant for the button before don't count
  await page.keyboard.press('Space')
  heard.push(price)
  for (let n = 3; n <= 5; n++) heard.push(await hear(page, n, true))

  // Now the amount alone, as on a tag, in silence. Never the one he has just heard.
  await page.evaluate(() => delete document.documentElement.dataset.played)
  price = await current(page, 6)
  expect(price.display).not.toBe(heard[4].display)
  await expect(page.locator('[data-task=say]')).toContainText('Say this')
  await expect(page.getByRole('main').getByText(price.display, { exact: true })).toBeVisible()
  await expect(page.getByText(price.r, { exact: true })).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-played')
  // The answer with its sound and its words; a double tap on the button doesn't answer too.
  await footer(page).getByRole('button', { name: 'Show the Khmer' }).dblclick()
  await played(page, price.audio)
  await saysWords(page, price)
  await expect(page.getByRole('button', { name: 'slow' })).toBeVisible()
  await expect(footer(page).getByRole('button', { name: 'Got it' })).toBeVisible()
  await page.waitForTimeout(400)
  await footer(page).getByRole('button', { name: 'Got it' }).click()
  const said = [price]
  // Undo brings it back as a question.
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '6 / 10')
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await current(page, 6)).toBe(price)
  await expect(words(page)).toHaveCount(0)
  await say(page, 6, true)
  // The one he misheard he can't say either.
  for (let n = 7; n <= 10; n++) said.push(await say(page, n, (await current(page, n)).display !== heard[0].display && n > 6))
  expect(said.map((p) => p.display).sort()).toEqual(heard.map((p) => p.display).sort())

  // By amount, as the list and the button count: missing one both ways is missing one.
  const missedBoth = said[0].display !== heard[0].display
  await expect(page.getByRole('heading', { name: '4 of 5' })).toBeVisible()
  // Once, however often it was missed, and its words open.
  const missed = page.getByRole('region', { name: 'Missed' }).getByRole('listitem')
  await expect(missed).toHaveCount(1)
  await expect(missed).toContainText(heard[0].display)
  await missed.getByRole('button', { expanded: false }).click()
  await expect(missed.getByRole('group', { name: 'Words' }).getByRole('button').first()).toBeVisible()
  await expect(page.getByText('Just for fun: your reviews don’t change.')).toBeVisible()
  expect(await storedEvents(page)).toEqual(before)

  // Only that one, the way it was missed.
  await page.getByRole('button', { name: 'Only this one again' }).click()
  await hear(page, 1, true, missedBoth ? 2 : 1)
  if (missedBoth) await say(page, 2, true, 2)
  await expect(page.getByRole('heading', { name: '1 of 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Another round' })).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page).toHaveURL(`${ORIGIN}/`)
})

test('the next round has other amounts; the old address for saying them opens the round', async ({ page }) => {
  await start(page)
  await page.goto('/drill/prices/say')
  await expect(page).toHaveURL(/\/drill\/prices$/)
  const first: string[] = []
  for (let n = 1; n <= 5; n++) first.push((await hear(page, n, true)).display)
  for (let n = 6; n <= 10; n++) await say(page, n, true)
  await expect(page.getByRole('heading', { name: '5 of 5' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Missed' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Another round' }).click()
  const second: string[] = []
  for (let n = 1; n <= 5; n++) second.push((await hear(page, n, true)).display)
  expect(second.filter((d) => first.includes(d))).toEqual([])
})

test('a price that sounds off can be flagged once answered (before, the flag would give it away)', async ({ page }) => {
  await start(page)
  await page.goto('/drill/prices')
  const price = await current(page, 1)
  await expect(page.getByRole('button', { name: 'Flag this price' })).toHaveCount(0)
  await answers(page).getByRole('button', { name: price.display, exact: true }).click()

  await page.getByRole('button', { name: 'Flag this price' }).click()
  const sheet = page.getByRole('dialog', { name: 'Flag this price' })
  await expect(sheet.getByText(price.r, { exact: true })).toBeVisible()
  await expect(sheet.getByText(price.display, { exact: true })).toBeVisible()
  await sheet.getByLabel('How would you say it? (optional)').fill('pi poan pram roy')
  await sheet.getByLabel('How would you say it? (optional)').press('Space') // typing doesn't move the drill on
  const sent = page.waitForResponse((r) => r.url().endsWith('/api/flags') && r.request().method() === 'POST')
  await sheet.getByRole('button', { name: 'Send flag' }).click()
  const res = await sent
  expect(res.status()).toBe(204)
  expect(res.request().postDataJSON()).toMatchObject({ noteId: price.id, kind: 'wrong', suggestion: 'pi poan pram roy', deckVersion: deck.version })
  await expect(sheet).toBeHidden()
  expect(await current(page, 1)).toBe(price)
})

test('a price whose sound won’t load is spelled out, so the round goes on', async ({ page }) => {
  await page.route('**/content/audio/**', (r) => r.abort())
  await start(page)
  await page.goto('/drill/prices')
  const price = await current(page, 1)
  await expect(page.getByRole('main').getByText(price.r, { exact: true })).toBeVisible()
  await expect(page.locator('[data-sound-trouble]')).toHaveCount(1)
})

test('whether he was right is in sight on small phones and with big text, however long the number', async ({ page }) => {
  await start(page)
  for (const [width, height] of [[360, 640], [320, 568], [277, 492]])
    for (const drill of [`${ORIGIN.replace('//', '//en.')}/drill/phones`, `${ORIGIN}/drill/prices`]) {
      await page.setViewportSize({ width, height })
      await page.goto(drill)
      const choices = page.locator('[data-answers]').getByRole('button')
      for (let n = 0; n < 3; n++) {
        await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(n))
        const { display } = prices.get((await page.locator('[data-price]').getAttribute('data-price'))!)!
        const wrong = choices.filter({ hasNotText: display }).first()
        const text = (await wrong.textContent())!
        const place = (await wrong.boundingBox())!.y
        await wrong.click()
        await expect(footer(page).getByRole('button')).toBeVisible()
        const named = (amount: string) => page.locator('[data-answers]').getByRole('button', { name: new RegExp(`^${escapeRe(amount)} \\(`) })
        for (const shown of [named(display), named(text)]) {
          await expect(shown).toBeInViewport({ ratio: 1 })
          // And nothing lies over it: a tap in its middle reaches it.
          expect(await shown.evaluate((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 4)) })).toBe(true)
        }
        // Under his finger still, but where the two others leave to make room.
        if (height > 540) expect(Math.abs((await named(text).boundingBox())!.y - place)).toBeLessThan(2)
        await footer(page).getByRole('button').click()
      }
    }
})

test('the first question can be played again with very big text, where the choice of numbers takes two rows', async ({ page }) => {
  await start(page)
  // 360 and 320 px wide at 150 %. On the narrowest, riel and phone numbers take two lines each, and half of the play button is still behind them.
  for (const [width, height] of [[240, 493], [240, 430], [213, 378]])
    for (const drill of width > 213 ? ['prices', 'times', 'phones'] : ['times']) {
      await page.setViewportSize({ width, height })
      await page.goto(`${ORIGIN.replace('//', '//en.')}/drill/${drill}`)
      const buttons = page.locator('[data-price]').getByRole('button')
      await expect(page.locator('[data-answers]').getByRole('button')).toHaveCount(4)
      // The play button and the slow one: nothing lies over their middle.
      for (const i of [0, 1])
        expect(await buttons.nth(i).evaluate((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), `${drill} at ${width}x${height}, button ${i + 1}`).toBe(true)
      // The choice is still there, further down.
      const choice = page.getByRole('radio').last()
      await choice.scrollIntoViewIfNeeded()
      await expect(choice).toBeVisible()
    }
})

test('the words of every number play without a signal too', async ({ page }) => {
  await start(page)
  await page.goto('/drill/prices')
  const price = await current(page, 1)
  const needs = price.words!.map((w) => deck.lexicon[w.km]).map((w) => (price.spk === 'm' ? (w.audioM ?? w.audio) : w.audio)!)
  const saved = () => page.evaluate(async () => (await (await caches.open('kd-audio')).keys()).map((r) => r.url.split('/').at(-1)!))
  await expect.poll(async () => { const has = await saved(); return needs.filter((f) => !has.includes(f)) }, { timeout: 20_000 }).toEqual([])
})

test('Say English: at the end a price is the figure it was, and a phone number breaks only between its groups', async ({ page }) => {
  await start(page)
  for (const set of ['prices', 'phones']) {
    await page.goto(`${ORIGIN.replace('//', '//en.')}/drill/${set}`)
    for (let n = 0; n < 10; n++) {
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(n))
      await page.keyboard.press(n < 5 ? '1' : 'Space')
      await page.waitForTimeout(400)
      await page.keyboard.press(n < 5 ? 'Space' : '1')
    }
    const rows = page.locator('section[aria-labelledby=missed] li')
    await expect(rows).toHaveCount(5)
    for (const row of await rows.all()) {
      const text = (await row.textContent())!
      if (set === 'prices') expect(text).toMatch(/(\$[\d.]+|[\d,]+ riel)$/)
      else expect(text.split(', ')[1]).toMatch(/^\w+\u00a0\w+\u00a0\w+$/)
    }
  }
})
