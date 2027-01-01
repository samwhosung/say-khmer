import type { Page } from '@playwright/test'
import common from '../../src/web/lib/i18n/common'
import intro from '../../src/web/lib/i18n/intro'
import play from '../../src/web/lib/i18n/play'
import { deckEn, expect, firstCards, gotIt, ORIGIN, seedAnswers, start, storedEvents, test } from './helpers'

// The practice games' way in: the strip on Today, and who gets which game.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const EN = ORIGIN.replace('//', '//en.')
const strip = (page: Page, t = play.en) => page.getByRole('navigation', { name: t.strip.label })
const tiles = (page: Page, t = play.en) => strip(page, t).getByRole('link')

/** Two new phrases a day, to get through a first day quickly. */
const shortDays = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('khmer-daily')
        open.onsuccess = () => {
          const tx = open.result.transaction('settings', 'readwrite')
          tx.objectStore('settings').put({ value: { newPerDay: 2 }, updatedAt: Date.now(), dirty: false }, 'current')
          tx.oncomplete = () => (open.result.close(), resolve())
        }
      }),
  )

test('a new person sees no strip until the first day is done', async ({ page }) => {
  await start(page)
  await shortDays(page)
  await page.reload()
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await gotIt(page)
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible()
  await expect(strip(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Continue' }).click()
  await gotIt(page)
  await page.getByRole('button', { name: 'Check them now' }).click()
  await gotIt(page)
  await gotIt(page)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'All done for today' })).toBeVisible()
  // Two phrases are enough for no game yet: only what doesn't need any.
  await expect(tiles(page)).toHaveText([/Heading out$/, /Sounds$/])
})

test('the start screen is gone for good once the app has drawn: a game still on its way can’t bring it back', async ({ page }) => {
  expect(await (await page.request.get('/')).text()).toContain('id="hello"') // it's on the page the server sends
  await start(page)
  await expect(page.locator('#hello')).toHaveCount(0)
})

/** Every tile whole on the screen, all equally wide, and nothing to scroll sideways. */
async function rowFits(page: Page, t: typeof play.en, count: number) {
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 })
    // All at the same moment: the page may still be rising into place.
    const boxes = await tiles(page, t).evaluateAll((all) => all.map((x) => x.getBoundingClientRect().toJSON() as DOMRect))
    expect(boxes).toHaveLength(count)
    for (const b of boxes) {
      expect(b.x, `at ${width}`).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width, `at ${width}`).toBeLessThanOrEqual(width)
      expect(Math.abs(b.width - boxes[0].width)).toBeLessThan(1)
      expect(Math.abs(b.y - boxes[0].y)).toBeLessThan(1)
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(await strip(page, t).evaluate((e) => [e, ...e.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible').length)).toBe(0)
  }
}

// Sounds are on here; a Say Khmer without them has the other three (lib/app.ts).
test('a month in, every game is there, in one row that fits the smallest phone', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  await expect(tiles(page)).toHaveText([/Heading out$/, /Sounds$/, /Your part$/, /Prices$/])
  await expect(strip(page).locator('svg[data-art]')).toHaveCount(4)
  await rowFits(page, play.en, 4)
})

test('a new game’s tile comes at the end: the others stay where they are', async ({ page }) => {
  await start(page)
  let before: { name: string; x: number; width: number }[] = []
  for (const n of [15, 53, 80, 450]) {
    await seedAnswers(page, firstCards(n))
    await expect(tiles(page).first()).toBeVisible()
    const now = await Promise.all((await tiles(page).all()).map(async (x) => ({ name: await x.innerText(), x: (await x.boundingBox())!.x, width: (await x.boundingBox())!.width })))
    expect(now.slice(0, before.length)).toEqual(before)
    before = now
  }
  expect(before).toHaveLength(4)
})

test('each tile opens its game; going back asks nothing, and nothing is logged', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  const before = await storedEvents(page)
  for (const [name, path, out] of [
    ['Heading out', '/packs', 'Back'],
    ['Your part', '/play/part', 'Back'],
    ['Prices', '/drill/prices', 'Close'],
  ]) {
    await strip(page).getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveURL(`${ORIGIN}${path}`)
    await page.getByRole('button', { name: out, exact: true }).click()
    await expect(page).toHaveURL(`${ORIGIN}/`)
  }
  expect(await storedEvents(page)).toEqual(before)
})

test('a link to a game that’s gone leads to Today, in both apps', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  await page.goto(`${EN}/`)
  await page.getByRole('dialog', { name: intro.km.first.label }).getByRole('button', { name: intro.km.skip }).click()
  for (const origin of [ORIGIN, EN])
    for (const path of ['/play/mix', '/play/comebacks', '/play/pictures']) {
      await page.goto(`${origin}${path}`)
      await expect(page).toHaveURL(`${origin}/`)
      await expect(page.getByRole('main').locator('#start-title, h2').first()).toBeVisible()
    }
})

test('a game without enough for a round isn’t offered, and its link goes home', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(8))
  await expect(tiles(page)).toHaveText([/Heading out$/, /Sounds$/])
  for (const path of ['/play/part', '/play/part/no-such-conversation']) {
    await page.goto(path)
    await expect(page).toHaveURL(`${ORIGIN}/`)
  }
  await page.goto('/packs/no-such-set')
  await expect(page).toHaveURL(`${ORIGIN}/packs`)
})

test('Say English has its four, in one row that fits the smallest phone', async ({ page }) => {
  await page.goto(`${EN}/`)
  const sheet = page.getByRole('dialog', { name: intro.km.first.label })
  await sheet.getByRole('button', { name: intro.km.skip }).click()
  await expect(sheet).toBeHidden()
  await expect(strip(page, play.km)).toHaveCount(0)
  await seedAnswers(page, firstCards(200, deckEn))
  const { packs, numbers, sounds, part } = play.km.strip
  await expect(tiles(page, play.km)).toHaveText([packs, numbers, sounds, part].map((x) => new RegExp(`${x}$`)))
  await rowFits(page, play.km, 4)
  await strip(page, play.km).getByRole('link', { name: part }).click()
  await page.getByRole('button', { name: common.km.back }).click()
  await expect(page).toHaveURL(`${EN}/`)
})
