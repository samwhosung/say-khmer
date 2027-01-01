import { expect, firstCards, ORIGIN, seedAnswers, start, test } from './helpers'

// The way out of a game. Who gets which is in play.spec.ts; the games themselves are in packs.spec.ts (Heading out, Your part) and
// drill.spec.ts (Prices).
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('closing a game goes back, so the back gesture doesn’t open it again', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  const tile = page.getByRole('link', { name: /Prices$/ })
  await page.getByRole('link', { name: 'Phrases', exact: true }).click()
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await tile.click()
  await expect(page).toHaveURL(`${ORIGIN}/drill/prices`)
  // Both taps of a double tap at once: only one of them goes back.
  await page.getByRole('button', { name: 'End drill' }).evaluate((x: HTMLElement) => (x.click(), x.click()))
  await expect(tile).toBeVisible()
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(`${ORIGIN}/`)
  await expect(tile).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(`${ORIGIN}/phrases`)
})
