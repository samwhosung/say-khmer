import type { Page } from '@playwright/test'
import common from '../../src/web/lib/i18n/common'
import intro from '../../src/web/lib/i18n/intro'
import play from '../../src/web/lib/i18n/play'
import study from '../../src/web/lib/i18n/study'
import { isDialogue, type Deck, type Dialogue } from '../../src/shared/content'
import { deck, deckEn, expect, firstCards, ORIGIN, seedAnswers, start, storedEvents, test } from './helpers'

// Your part: the list, a talk line by line, and its end.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const EN = ORIGIN.replace('//', '//en.')
const withPart = (d: Deck) => d.notes.filter((n): n is Dialogue => isDialogue(n) && n.practice?.turn !== undefined)
/** The ones somebody has met who has met so many phrases, in the list's order. */
const metTalks = (n: number, d = deck) => withPart(d).filter((x) => firstCards(n, d).includes(`${x.id}:listen`))
const his = (n: Dialogue) => n.lines.filter((l) => l.you)
const bar = (page: Page, name: string) => page.locator('footer').getByRole('button', { name: new RegExp(`^${name}`) })
const header = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const through = (page: Page) => page.getByRole('progressbar')
const head = (page: Page) => page.locator('[data-task]')
const bubbles = (page: Page) => page.getByRole('main').getByRole('listitem')

/** With the big button on to his turn at line `at` of the talk. */
async function toTurn(page: Page, note: Dialogue, at: number, t = study.en.dialogue) {
  const said = note.lines.slice(0, at).filter((l) => l.you).length
  const on = page.locator('footer').getByRole('button', { name: new RegExp(`^(${[t.start, t.skip, t.goOn, t.showMyLine].join('|')})`) })
  await expect(async () => {
    const there = (await bar(page, t.showMyLine).isVisible()) && (await through(page).getAttribute('aria-valuenow')) === String(said)
    // Looked at and tapped in one go. A click() waits while the button ignores taps (SETTLE_MS), and by then it may be the one that shows
    // his line: that tap would go too far.
    if (!there)
      await on.evaluate((b: HTMLElement, [mine, n]) => {
        const his = b.textContent!.startsWith(mine) && document.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow') === n
        if (!his) b.click()
      }, [t.showMyLine, String(said)], { timeout: 500 })
    await expect(through(page)).toHaveAttribute('aria-valuenow', String(said), { timeout: 100 })
    await expect(bar(page, t.showMyLine)).toBeVisible({ timeout: 300 })
  }).toPass({ timeout: 20_000 })
}

/** ...and from his last turn to the end. */
async function toEnd(page: Page, note: Dialogue, ui: typeof study.en = study.en) {
  const t = ui.dialogue
  if ((await through(page).getAttribute('aria-valuenow')) !== String(his(note).length)) await toTurn(page, note, note.lines.findLastIndex((l) => l.you), t)
  const transcript = page.getByRole('list', { name: t.transcript })
  await expect(async () => {
    if (!(await transcript.isVisible())) await page.locator('footer').getByRole('button').click({ timeout: 500 })
    await expect(transcript).toBeVisible({ timeout: 300 })
  }).toPass({ timeout: 20_000 })
}

test('the list: what isn’t played yet, then what is, with a mark; after a talk the next one stands on top', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  const talks = metTalks(450)
  const { notPlayed, played, yourLines } = play.en.part
  const rows = (name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')
  await page.goto('/play/part')
  await expect(rows(notPlayed)).toHaveCount(talks.length)
  await expect(page.getByRole('region', { name: played, exact: true })).toHaveCount(0)
  await expect(rows(notPlayed).first()).toContainText(yourLines(his(talks[0]).length))

  await rows(notPlayed).first().getByRole('link').click()
  await toEnd(page, talks[0])
  await expect(page.getByRole('heading', { level: 1, name: play.en.part.whole })).toBeFocused()
  await expect(page.getByText(play.en.round.justForFun)).toBeVisible()
  // Again is the same one from its start.
  await page.getByRole('button', { name: play.en.part.again, exact: true }).click()
  await expect(through(page)).toHaveAttribute('aria-valuenow', '0')
  await toEnd(page, talks[0])
  await page.getByRole('button', { name: common.en.done, exact: true }).click()
  await expect(page).toHaveURL(`${ORIGIN}/play/part`)
  await expect(rows(notPlayed)).toHaveCount(talks.length - 1)
  await expect(rows(notPlayed).first()).toContainText(talks[1].en)
  await expect(rows(notPlayed).first()).toBeInViewport()
  await expect(rows(played)).toHaveCount(1)
  await expect(rows(played).getByRole('img', { name: played })).toBeVisible()
  // To close one in the middle doesn't count as played.
  await rows(notPlayed).first().getByRole('link').click()
  await header(page, common.en.close).click()
  await expect(rows(played)).toHaveCount(1)
  // A game: nothing of it is a review.
  expect((await storedEvents(page)).length).toBe(firstCards(450).length)
})

test('sixty-one conversations played keep their marks, the one longest ago first', async ({ page }) => {
  await start(page)
  const all = withPart(deck).filter((n) => !n.adult)
  const old = all.slice(0, 61).map((n) => n.id).reverse()
  await seedAnswers(page, all.slice(0, 63).map((n) => `${n.id}:listen`))
  await page.evaluate((ids) => localStorage.setItem('kd-play-part', JSON.stringify(ids)), old)
  const played = () => page.getByRole('region', { name: play.en.part.played, exact: true }).getByRole('listitem')
  await page.goto('/play/part')
  await expect(played()).toHaveCount(61)
  await expect(played().first()).toHaveAttribute('data-note-id', old[0])
  // One more, and none of them is forgotten for it.
  await page.getByRole('region', { name: play.en.part.notPlayed }).getByRole('link').first().click()
  await toEnd(page, all[61])
  await page.getByRole('button', { name: common.en.done, exact: true }).click()
  await expect(played()).toHaveCount(62)
  await expect(played().last()).toHaveAttribute('data-note-id', all[61].id)
})

for (const app of ['Say Khmer', 'Say English'] as const)
  test(`${app}: a talk grows down from one place, the bar counts his lines, and every line said opens its words`, async ({ page }) => {
    const en = app === 'Say English'
    const [d, ui, games] = en ? [deckEn, study.km, play.km] : [deck, study.en, play.en]
    const t = ui.dialogue
    if (en) {
      await page.goto(`${EN}/`)
      await page.getByRole('dialog', { name: intro.km.first.label }).getByRole('button', { name: intro.km.skip }).click()
    } else await start(page)
    // Three or more lines with a turn of his after one of theirs; in Say Khmer one with both kinds of turn.
    const note = withPart(d).find((n) => n.lines.length >= 3 && his(n).length >= 2 && (en || (his(n).some((l) => l.cue) && his(n).some((l) => !l.cue))))!
    await page.goto(`${en ? EN : ORIGIN}/play/part/${note.id}`)
    await expect(page.getByRole('region', { name: games.strip.part })).toBeVisible()
    const top = async () => (await page.locator('[data-talk]').boundingBox())!.y
    const at0 = await top()
    const undo = header(page, ui.topBar.undo)
    const flag = header(page, ui.topBar.flag)
    await expect(through(page)).toHaveAttribute('aria-valuetext', `0 / ${his(note).length}`)
    await expect(undo).toBeDisabled()

    let said = 0
    for (const [at, line] of note.lines.entries()) {
      if (!line.you) continue
      await toTurn(page, note, at, t)
      // Given word for word it's pale, as Say this is; solid is only for his own words.
      await expect(head(page)).toHaveAttribute('data-tone', line.cue ? 'own' : 'given')
      await expect(head(page)).toHaveAttribute('data-task', line.cue ? 'turn' : 'turnSay')
      await expect(flag).toBeDisabled()
      // Nothing of his line is given away, and theirs is only to hear.
      await expect(page.getByRole('main').getByText(line.r, { exact: true })).toHaveCount(0)
      if (at > 0) await expect(bubbles(page).last().locator('[aria-expanded]')).toHaveCount(0)
      await expect(page.locator('main svg[data-art]')).toHaveCount(0)
      expect(Math.abs((await top()) - at0)).toBeLessThanOrEqual(2)

      await bar(page, t.showMyLine).click()
      await expect(through(page)).toHaveAttribute('aria-valuetext', `${++said} / ${his(note).length}`)
      expect(Math.abs((await top()) - at0)).toBeLessThanOrEqual(2)
      await expect(flag).toBeEnabled()
      await expect(undo).toBeEnabled()
      // His line, as it's shown: both sounds, and its words without a tap.
      const mine = bubbles(page).last()
      await expect(mine.getByRole('button', { name: line.r, exact: true })).toBeVisible()
      await expect(mine.getByRole('button', { name: new RegExp(`“${line.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}”$`) })).toHaveCount(2)
      await expect(mine.getByRole('group')).toBeVisible()
      // Every line before it is a phrase like any other, one open at a time.
      for (const [i, l] of note.lines.slice(0, at).entries()) {
        await bubbles(page).nth(i).getByRole('button', { name: l.r, exact: true }).click()
        await expect(page.locator('main [aria-expanded="true"]')).toHaveCount(1)
        await expect(bubbles(page).nth(i).getByRole('group').getByRole('button')).not.toHaveCount(0)
      }
    }
    // A word opens its sheet, and nothing in it leads away.
    const address = page.url()
    await bubbles(page).last().getByRole('group').getByRole('button').first().click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('link')).toHaveCount(0)
    expect(page.url()).toBe(address)
  })

test('Undo brings his last turn back, one after another, and also from the end', async ({ page }) => {
  await start(page)
  const note = withPart(deck).find((n) => his(n).length === 3)!
  const turns = note.lines.flatMap((l, i) => (l.you ? [i] : []))
  await page.goto(`/play/part/${note.id}`)
  const undo = header(page, study.en.topBar.undo)
  const show = bar(page, study.en.dialogue.showMyLine)
  const asked = async (at: number, said: number) => {
    await expect(show).toBeVisible()
    await expect(through(page)).toHaveAttribute('aria-valuenow', String(said))
    await expect(page.getByRole('main').getByText(note.lines[at].cue ?? `“${note.lines[at].en}”`, { exact: true })).toBeInViewport()
  }
  await toEnd(page, note)
  await expect(through(page)).toHaveAttribute('aria-valuetext', '3 / 3')
  await undo.click()
  await asked(turns[2], 2)
  await undo.click()
  await asked(turns[1], 1)
  await page.keyboard.press('u')
  await asked(turns[0], 0)
  await expect(undo).toBeDisabled()
  // The line he has just seen is asked again too, and from there the talk goes on.
  await show.click()
  await expect(bar(page, study.en.dialogue.goOn)).toBeVisible()
  await undo.click()
  await asked(turns[0], 0)
  await toEnd(page, note)
})

test('a phone held sideways: the talk starts at its top, and what to say and what they said are in sight', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 320 })
  await start(page)
  const talks = withPart(deck)
  const scrolled = () => page.getByRole('main').evaluate((m) => m.scrollTop)
  for (const note of [talks.find((n) => n.lines[0].you && n.lines[0].cue)!, talks.find((n) => !n.lines[0].you && his(n).length > 1 && his(n).some((l) => !l.cue))!]) {
    await page.goto(`/play/part/${note.id}`)
    const title = page.locator('[data-talk]')
    await expect(title).toBeInViewport({ ratio: 1 })
    await expect(title).toContainText(note.en)
    await page.waitForTimeout(400)
    if (note.lines[0].you) await expect(bar(page, study.en.dialogue.showMyLine)).toBeVisible()
    if ((await through(page).getAttribute('aria-valuenow')) === '0' && note.lines[0].you) expect(await scrolled()).toBe(0)
    for (const [at, line] of note.lines.entries()) {
      if (!line.you) continue
      await toTurn(page, note, at)
      await expect(page.getByRole('main').getByText(line.cue ?? `“${line.en}”`, { exact: true })).toBeInViewport({ ratio: 1 })
      await bar(page, study.en.dialogue.showMyLine).click()
      // His line and both its sounds.
      const mine = bubbles(page).last()
      await expect(mine.getByRole('button', { name: line.r, exact: true })).toBeInViewport({ ratio: 1 })
      for (const sound of await mine.getByRole('button', { name: /“.*”$/ }).all()) await expect(sound).toBeInViewport({ ratio: 1 })
    }
  }
})

test('looking back while they talk stops the talk there, and it goes on when he wants', async ({ page }) => {
  await start(page)
  // They answer him, and it's his turn again.
  const note = withPart(deck).find((n) => n.lines[0].you && !n.lines[1].you && n.lines[2]?.you)!
  const t = study.en.dialogue
  // They talk very slowly here, so that there's time to look back.
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      this.defaultPlaybackRate = this.playbackRate = 0.1
      return play.call(this)
    }
  })
  await page.goto(`/play/part/${note.id}`)
  await bar(page, t.showMyLine).click()
  await bar(page, t.goOn).click()
  await expect(bar(page, t.skip)).toBeVisible()
  await bubbles(page).first().getByRole('button', { name: /^Play “/ }).click()
  await expect(head(page)).toHaveAttribute('data-task', 'theirTurn')
  await expect(bar(page, t.goOn)).toBeVisible()
  await bar(page, t.goOn).click()
  await expect(bar(page, t.skip).or(bar(page, t.showMyLine))).toBeVisible()
  await toTurn(page, note, 2)
})

test('a conversation’s page offers his part, met or not; Done and Close return there', async ({ page }) => {
  await start(page)
  const note = withPart(deck)[0]
  for (const way of [common.en.done, common.en.close]) {
    await page.goto(`/phrases/${note.id}`)
    await page.getByRole('button', { name: play.en.part.play }).click()
    await expect(page).toHaveURL(`${ORIGIN}/play/part/${note.id}`)
    await expect(page.getByRole('region', { name: play.en.strip.part })).toBeVisible()
    await toEnd(page, note)
    await header(page, way).click()
    await expect(page).toHaveURL(`${ORIGIN}/phrases/${note.id}`)
  }
  expect(await storedEvents(page)).toEqual([])
})

test('once a talk is open, all its sounds are there without a signal, slow ones and single words too', async ({ page }) => {
  await start(page)
  const note = withPart(deck)[0]
  await page.goto(`/play/part/${note.id}`)
  const needs = note.lines.flatMap((l) => [l.audio, l.audioSlow])
  const saved = () => page.evaluate(async () => (await (await caches.open('kd-audio')).keys()).map((r) => r.url.split('/').at(-1)!))
  await expect.poll(async () => { const has = await saved(); return needs.filter((f) => !has.includes(f)) }, { timeout: 20_000 }).toEqual([])
  await expect.poll(async () => (await saved()).length, { timeout: 20_000 }).toBeGreaterThan(new Set(needs).size)
})

test('what they said can be shown on his turn, as on an answer card, and no help moves his bubble', async ({ page }) => {
  await start(page)
  const note = withPart(deck).find((n) => !n.lines[0].you && n.lines[1].you && !n.lines[1].cue && n.lines[1].r.includes(' '))!
  await page.goto(`/play/part/${note.id}`)
  await toTurn(page, note, 1)
  await expect(page.getByRole('main').getByText(note.lines[0].r, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: study.en.faces.showTheirs }).click()
  const theirs = bubbles(page).first()
  await expect(theirs.getByRole('button', { name: note.lines[0].r, exact: true })).toBeVisible()
  await expect(theirs).toContainText(note.lines[0].en)
  await expect(head(page)).toHaveAttribute('data-task', 'turnSay')
  // A word's sheet lists no phrases yet: his line may be one of them.
  await theirs.getByRole('button', { name: note.lines[0].r, exact: true }).click()
  await theirs.getByRole('group').getByRole('button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/^In \d+ phrases?$/)).toHaveCount(0)
  await page.keyboard.press('Escape')

  const told = withPart(deck).find((n) => n.lines[0].you && n.lines[0].cue && n.lines[0].r.split(' ')[0].length < 5 && n.lines[0].r.includes(' '))!
  for (const [width, height] of [[390, 844], [320, 568], [277, 492]]) {
    await page.setViewportSize({ width, height })
    await page.goto(`/play/part/${told.id}`)
    const bubble = page.getByRole('main').locator('.border-accent')
    const before = await bubble.boundingBox()
    await page.getByRole('button', { name: study.en.faces.firstWord }).click()
    await expect(page.getByRole('main').getByText(`${told.lines[0].r.split(' ')[0]} …`)).toBeVisible()
    expect(await bubble.boundingBox()).toEqual(before)
  }
})

test('after his line he is told to compare, and on small screens no line is cut in half under the head', async ({ page }) => {
  await start(page)
  const note = withPart(deck).find((n) => !n.lines[0].you && his(n).length >= 2)!
  for (const [width, height] of [[740, 360], [277, 492], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await page.goto(`/play/part/${note.id}`)
    for (const [at, line] of note.lines.entries()) {
      if (!line.you) continue
      await toTurn(page, note, at)
      await bar(page, study.en.dialogue.showMyLine).click()
      await expect(head(page).getByText('Compare', { exact: true })).toBeInViewport({ ratio: 1 })
      await page.waitForTimeout(300)
      if (width > height) expect((await head(page).boundingBox())!.height).toBeLessThan(60)
      const cut = await page.evaluate(() => {
        const top = document.querySelector('[data-task]')!.getBoundingClientRect().bottom
        return [...document.querySelectorAll('main ol > li')].filter((li) => li.getBoundingClientRect().top < top - 1 && li.getBoundingClientRect().bottom > top + 1).length
      })
      expect(cut, `${width}x${height}, line ${at}`).toBe(0)
    }
    await toEnd(page, note)
    // The whole conversation begins in sight.
    const first = bubbles(page).first().getByRole('button', { name: note.lines[0].r, exact: true })
    const bottom = (await page.locator('.fixed footer').boundingBox())!.y
    const box = (await first.boundingBox())!
    expect(box.y + box.height, `${width}x${height}`).toBeLessThanOrEqual(bottom)
  }
})

test('a key pressed in the moment a talk ends does no harm', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await start(page)
  // They have the last word, so it ends by itself.
  const note = withPart(deck).find((n) => !n.lines.at(-1)!.you && n.lines.at(-2)!.you)!
  await page.goto(`/play/part/${note.id}`)
  await toTurn(page, note, note.lines.length - 2)
  await bar(page, study.en.dialogue.showMyLine).click()
  await page.evaluate(() => {
    const talk = document.querySelector('[data-talk]')!
    new MutationObserver((_, o) => {
      if (talk.isConnected) return
      o.disconnect()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
      document.documentElement.dataset.pressed = ''
    }).observe(document.body, { childList: true, subtree: true })
  })
  await page.waitForTimeout(400)
  await bar(page, study.en.dialogue.goOn).click()
  await expect(page.locator('html')).toHaveAttribute('data-pressed', '', { timeout: 20_000 })
  expect(errors).toEqual([])
})
