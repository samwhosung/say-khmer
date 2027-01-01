import type { Page } from '@playwright/test'
import cards from '../../src/web/lib/i18n/cards'
import common from '../../src/web/lib/i18n/common'
import enapp from '../../src/web/lib/i18n/enapp'
import intro from '../../src/web/lib/i18n/intro'
import phrases from '../../src/web/lib/i18n/phrases'
import play from '../../src/web/lib/i18n/play'
import study from '../../src/web/lib/i18n/study'
import { isDialogue, noteAudio, type Dialogue } from '../../src/shared/content'
import { DEFAULT_SETTINGS } from '../../src/shared/api'
import type { Met } from '../../src/web/lib/play/met'
import { dealWarmUp, packSounds, saidToHim, type WarmUpStep } from '../../src/web/lib/play/packs'
import { seeded } from '../../src/web/lib/play/round'
import { deck, deckEn, expect, firstCards, noteById, ORIGIN, seedAnswers, SHOW, start, storedEvents, test } from './helpers'

// Heading out (a set's page, Warm up, lines to send) and Your part.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const EN = ORIGIN.replace('//', '//en.')
const listen = (ids: string[]) => ids.map((id) => `${id}:${noteById(id).dir.includes('L') ? 'listen' : 'say'}`)
const pack = deck.packs!.find((p) => !p.adult && !p.send && noteById(p.notes[0]).reply?.audio)!
const said = pack.notes.map(noteById).filter((n) => !isDialogue(n) && saidToHim(pack, n) && n.reply)
const his = pack.notes.map(noteById).filter((n) => !isDialogue(n) && !saidToHim(pack, n))
const talk = pack.notes.map(noteById).find(isDialogue)!
const bar = (page: Page, name: string) => page.locator('footer').getByRole('button', { name: new RegExp(`^${name}`) })
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

/** Every clip started on this page, and whether one is playing: call trackSound before the page opens. */
async function trackSound(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { kdSound: { plays: number; el?: HTMLMediaElement } }
    w.kdSound = { plays: 0 }
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.kdSound.plays++
      w.kdSound.el = this
      return play.call(this)
    }
  })
}
const sound = (page: Page) =>
  page.evaluate(() => {
    const { plays, el } = (window as unknown as { kdSound: { plays: number; el?: HTMLMediaElement } }).kdSound
    return { plays, playing: !!el && !el.paused && !el.ended }
  })

/** Go through a conversation with the big button until its transcript shows. */
async function playThrough(page: Page, t = study.en.dialogue) {
  // Only the conversation's own steps: the buttons that come after it are the test's to press.
  const steps = [t.start, t.skip, t.skipToEnd, t.showMyLine, t.goOn]
  const step = page.locator('footer').getByRole('button', { name: new RegExp(`^(${steps.join('|')})`) })
  const transcript = page.getByRole('list', { name: t.transcript })
  await expect(async () => {
    if (!(await transcript.isVisible())) await step.click({ timeout: 500 })
    await expect(transcript).toBeVisible({ timeout: 300 })
  }).toPass({ timeout: 30_000 })
}

/** What a round of the set is for somebody who has met these. With ten phrases at most there is nothing left to chance. */
const dealt = (ids: string[], shown: string[] = [], asked: string[] = []): WarmUpStep[] => {
  const seen = new Set(ids)
  const met: Met = { seen, known: seen, notes: seen, hidden: new Set(), words: new Set() }
  return dealWarmUp(deck, pack, met, { asked: asked.map((id) => `${pack.id}:${id}`), shown }, seeded(1))
}
/** Ten phrases of the set and its conversation, all met. */
const ten = new Set([...said.slice(0, 3), ...his.slice(0, 7), talk])
const tenIds = pack.notes.filter((id) => ten.has(noteById(id)))
const warmUp = (page: Page) => page.getByRole('region', { name: 'Warm up' })
const through = (page: Page) => warmUp(page).getByRole('progressbar')
const undo = (page: Page) => page.getByRole('button', { name: study.en.topBar.undo, exact: true })
/** What the head of a card asks. */
const taskIs = (page: Page, s: WarmUpStep) => expect(warmUp(page).locator(`[data-task="${s.as === 'look' ? 'look' : isDialogue(s.note) ? 'talk' : s.kind}"]`)).toBeVisible()

test('a set warms up in its order: the cards of study, then the conversation, then what to go and use', async ({ page }) => {
  await start(page)
  // Answered in another order than the set's.
  await seedAnswers(page, listen([...tenIds].reverse()))
  const before = await storedEvents(page)
  await page.goto('/packs')
  await page.getByRole('link', { name: `${pack.title} ${play.en.packs.met(11, pack.notes.length)}` }).click()
  await expect(heading(page, pack.title)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Learn \d+ of these next$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Warm up' }).click()

  const round = warmUp(page)
  const steps = dealt(tenIds)
  expect(steps.map((s) => s.note.id)).toEqual(tenIds)
  expect(new Set(steps.map((s) => s.as)).size).toBeGreaterThanOrEqual(3)
  const flag = round.getByRole('button', { name: study.en.topBar.flag })
  for (const [i, s] of steps.entries()) {
    const n = s.note
    await expect(through(page)).toHaveAttribute('aria-valuenow', String(i))
    await expect(through(page)).toHaveAttribute('aria-valuemax', String(steps.length))
    if (s.as === 'part') {
      await playThrough(page)
      await expect(bar(page, 'Got it')).toHaveCount(0) // nothing to rate: it isn't one phrase
      await bar(page, 'Next').click()
      continue
    }
    await taskIs(page, s)
    // The flag would give the answer away.
    await expect(flag).toBeDisabled()
    if (s.as === 'say') {
      await expect(round.getByText(n.r, { exact: true })).toHaveCount(0)
    } else {
      // By ear: nothing that gives the meaning away.
      await expect(round.locator('svg[data-art]')).toHaveCount(0)
      await expect(round.getByText(n.en, { exact: true })).toHaveCount(0)
    }
    await bar(page, cards.en.show[s.as as 'listen' | 'say' | 'reply']).click()
    await expect(flag).toBeEnabled()
    await expect(round.getByText(n.r, { exact: true }).first()).toBeVisible()
    if (s.as === 'reply') await expect(round.getByText(n.reply!.r, { exact: true }).first()).toBeVisible()
    // His answer, unless it is one of the next cards: that one asks him for it.
    if (s.keepsAnswer) await expect(round.getByText(phrases.en.note.reply, { exact: true })).toHaveCount(0)
    await bar(page, i === 0 ? 'Not yet' : 'Got it').click()
  }

  await expect(heading(page, 'Go use one.')).toBeVisible()
  await expect(page.getByText('9 of 10', { exact: true })).toBeVisible()
  // The last two he says himself and had: one of them to go and use.
  const own = steps.slice(1).filter((s) => s.as === 'say').slice(-2)
  for (const { note } of own) await expect(page.getByRole('button', { name: note.r, exact: true })).toBeVisible()
  await expect(missed(page).getByRole('listitem')).toHaveCount(1)
  await expect(missed(page)).toContainText(steps[0].note.r)
  await expect(page.getByText(play.en.round.justForFun)).toBeVisible()

  // Only what he missed, and when nothing is left of that, another round.
  await page.getByRole('button', { name: 'Only this one again' }).click()
  await expect(through(page)).toHaveAttribute('aria-valuemax', '1')
  await taskIs(page, steps[0])
  await bar(page, SHOW).click()
  await bar(page, 'Got it').click()
  await expect(page.getByText('1 of 1', { exact: true })).toBeVisible()
  await expect(missed(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Another round' }).click()
  await expect(through(page)).toHaveAttribute('aria-valuenow', '0')
  await round.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(`${ORIGIN}/packs/${pack.id}`)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(`${ORIGIN}/packs`)
  expect(await storedEvents(page)).toEqual(before)
})
const missed = (page: Page) => page.getByRole('region', { name: play.en.round.missed, exact: true })

test('a double tap on an answer never rates the next card too, nor does one that shows it', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds))
  await page.goto(`/packs/${pack.id}/warm-up`)
  // The page makes both taps itself, where the thumb is: sent from here, the second can come late on a busy computer.
  const twice = (name: string, gap: number) =>
    bar(page, name).evaluate(async (el, gap) => {
      const box = el.getBoundingClientRect()
      const [clientX, clientY] = [box.x + box.width / 2, box.y + box.height / 2]
      const tap = (detail: number) => document.elementFromPoint(clientX, clientY)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail }))
      tap(1)
      if (gap) await new Promise((r) => setTimeout(r, gap))
      tap(2)
    }, gap)
  for (const [i, gap] of [0, 30, 90, 200].entries()) {
    await expect(bar(page, SHOW)).not.toHaveAttribute('aria-disabled')
    await twice(SHOW, gap)
    await expect(bar(page, 'Got it')).toBeVisible()
    await expect(through(page)).toHaveAttribute('aria-valuenow', String(i))
    await expect(bar(page, 'Got it')).not.toHaveAttribute('aria-disabled')
    await twice(i % 2 ? 'Got it' : 'Not yet', gap)
    // The next card, still with its question.
    await expect(bar(page, SHOW)).toBeVisible()
    await page.waitForTimeout(450)
    await expect(through(page)).toHaveAttribute('aria-valuenow', String(i + 1))
    await expect(bar(page, SHOW)).toBeVisible()
  }
})

test('Undo takes back the last answer, in the middle and from the end', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds))
  await page.goto(`/packs/${pack.id}/warm-up`)
  const steps = dealt(tenIds)
  const asks = steps.filter((s) => s.as !== 'part').length
  await expect(undo(page)).toBeDisabled()
  const answer = async (name: string) => {
    await bar(page, SHOW).click()
    await bar(page, name).click()
  }
  await answer('Not yet')
  await undo(page).click()
  // Its question again, and nothing else to take back.
  await expect(through(page)).toHaveAttribute('aria-valuenow', '0')
  await taskIs(page, steps[0])
  await expect(undo(page)).toBeDisabled()
  for (let i = 0; i < asks; i++) await answer('Got it')
  await playThrough(page)
  await bar(page, 'Next').click()
  await expect(page.getByText(`${asks} of ${asks}`, { exact: true })).toBeVisible()

  // From the end: the last thing he answered, and the conversation isn't played a second time.
  await undo(page).click()
  await taskIs(page, steps[asks - 1])
  await answer('Not yet')
  await expect(page.getByText(`${asks - 1} of ${asks}`, { exact: true })).toBeVisible()
  await expect(missed(page)).toContainText(steps[asks - 1].note.r)
  await page.keyboard.press('u')
  await taskIs(page, steps[asks - 1])
})

test('in the conversation at the end Undo, the flag and the keys go line by line, as in Your part', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds))
  await page.goto(`/packs/${pack.id}/warm-up`)
  const asks = dealt(tenIds).filter((s) => s.as !== 'part').length
  for (let i = 0; i < asks; i++) {
    await bar(page, SHOW).click()
    await bar(page, 'Got it').click()
  }
  const t = study.en.dialogue
  const show = bar(page, t.showMyLine)
  const on = page.locator('footer').getByRole('button', { name: new RegExp(`^(${[t.start, t.skip, t.goOn].join('|')})`) })
  await expect(async () => {
    if (!(await show.isVisible())) await on.click({ timeout: 500 })
    await expect(show).toBeVisible({ timeout: 300 })
  }).toPass()
  const flag = page.getByRole('button', { name: study.en.topBar.flag })
  await expect(flag).toBeDisabled()
  await show.click()
  await expect(flag).toBeEnabled()
  // The line, not the card before the talk.
  await undo(page).click()
  await expect(show).toBeVisible()
  await expect(through(page)).toHaveAttribute('aria-valuenow', String(asks))
  // Also from its end.
  await playThrough(page)
  await undo(page).click()
  await expect(show).toBeVisible()
  await expect(through(page)).toHaveAttribute('aria-valuenow', String(asks))
  // Before his first line there's none to take back: then it is the last answer.
  for (const _ of (talk as Dialogue).lines.filter((l) => l.you)) {
    await page.keyboard.press('u')
    await page.waitForTimeout(300)
  }
  await expect(through(page)).toHaveAttribute('aria-valuenow', String(asks - 1))
})

test('a help marks Not yet, also after Undo, and a tap on a word leads nowhere', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds))
  await page.goto(`/packs/${pack.id}/warm-up`)
  const steps = dealt(tenIds)
  const at = steps.findIndex((s) => s.as === 'reply')
  for (let i = 0; i < at; i++) {
    await bar(page, SHOW).click()
    await bar(page, 'Got it').click()
  }
  await taskIs(page, steps[at])
  await page.getByRole('button', { name: study.en.faces.showTheirs }).click()
  await bar(page, SHOW).click()
  await expect(bar(page, 'Not yet')).toHaveClass(/ring-2/)
  await bar(page, 'Got it').click()
  await undo(page).click()
  await bar(page, SHOW).click()
  await expect(bar(page, 'Not yet')).toHaveClass(/ring-2/)

  // A word opens its sheet over the round, which waits behind it.
  const { pathname } = new URL(page.url())
  await page.locator('main').getByRole('button', { name: steps[at].note.r, exact: true }).click()
  const word = steps[at].note.words[0]
  await page.locator('main').getByRole('button', { name: new RegExp(`^${word.r}\\b`) }).last().click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('link')).toHaveCount(0)
  await page.keyboard.press('2')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(through(page)).toHaveAttribute('aria-valuenow', String(at))
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(pathname)
})

test('everything he missed stands at the end, and Done is in sight on the smallest phones', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds.filter((id) => id !== talk.id)))
  await page.goto(`/packs/${pack.id}/warm-up`)
  const steps = dealt(tenIds.filter((id) => id !== talk.id))
  for (const s of steps.filter((x) => !isDialogue(x.note))) {
    await taskIs(page, s)
    await bar(page, SHOW).click()
    await bar(page, 'Not yet').click()
  }
  // The conversation, which he hasn't met, is one to listen to, with nothing to rate.
  await taskIs(page, steps.at(-1)!)
  await bar(page, SHOW).click()
  await expect(bar(page, 'Got it')).toHaveCount(0)
  await bar(page, 'Next').click()
  await expect(heading(page, '0 of 10')).toBeVisible()
  await expect(missed(page).getByRole('listitem')).toHaveCount(10)
  for (const [width, height] of [[390, 844], [320, 568], [277, 492], [740, 360]]) {
    await page.setViewportSize({ width, height })
    for (const name of ['Done', 'Only these 10 again']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  }
})

test('a double tap on the way out goes back one screen, not two', async ({ page }) => {
  await start(page)
  await seedAnswers(page, listen([...said, ...his].slice(0, 6).map((n) => n.id)))
  await page.goto('/packs')
  // The page makes both taps itself: sent from here, the second can come late on a busy computer, and be a tap of its own.
  const twice = async (name: string) => {
    await page.getByRole('button', { name, exact: true }).evaluate(async (el) => {
      const box = el.getBoundingClientRect()
      const [clientX, clientY] = [box.x + box.width / 2, box.y + box.height / 2]
      const tap = (detail: number) => document.elementFromPoint(clientX, clientY)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail }))
      tap(1)
      await new Promise((r) => setTimeout(r, 90))
      tap(2)
    })
    // Longer than the second tap would take to open something.
    await page.waitForTimeout(500)
  }
  const warmUp = async () => {
    await page.getByRole('button', { name: 'Warm up' }).click()
    await expect(page.getByRole('region', { name: 'Warm up' })).toBeVisible()
  }
  await page.getByRole('link', { name: new RegExp(`^${pack.title}`) }).click()

  // The X: the set's Back arrow is in the same corner.
  await warmUp()
  await twice('Close')
  await expect(page).toHaveURL(`${ORIGIN}/packs/${pack.id}`)

  // Done: the set's rows are where it was.
  await warmUp()
  // Ten phrases, up to two presses each, on a busy computer.
  await expect(async () => {
    if (!(await heading(page, 'Go use one.').isVisible())) await page.keyboard.press(' ')
    await expect(heading(page, 'Go use one.')).toBeVisible({ timeout: 100 })
  }).toPass({ intervals: [100], timeout: 40_000 })
  await page.waitForTimeout(400) // its own tap guard
  await twice('Done')
  await expect(page).toHaveURL(`${ORIGIN}/packs/${pack.id}`)

  // Back on the set.
  await twice('Back')
  await expect(page).toHaveURL(`${ORIGIN}/packs`)

  // Your part, opened from the conversation's own page: its Back arrow is there too.
  await page.goto(`/phrases/${talk.id}`)
  await page.getByRole('button', { name: 'Play your part' }).click()
  await expect(page.getByRole('region', { name: 'Your part' })).toBeVisible()
  await twice('Close')
  await expect(page).toHaveURL(`${ORIGIN}/phrases/${talk.id}`)
})

test('with automatic sound off, nothing plays until he taps', async ({ page }) => {
  await trackSound(page)
  await start(page)
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('khmer-daily')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('settings', 'readwrite')
          tx.objectStore('settings').put({ value, updatedAt: Date.now(), dirty: false }, 'current')
          tx.oncomplete = () => (open.result.close(), resolve())
          tx.onerror = () => reject(tx.error)
        }
      }),
    { ...DEFAULT_SETTINGS, autoplay: false },
  )
  // The first of these is said to him.
  await seedAnswers(page, listen([...said, ...his].slice(0, 10).map((n) => n.id)))
  await page.goto(`/packs/${pack.id}/warm-up`)
  const round = warmUp(page)
  await expect(round.locator('[data-task="listen"], [data-task="reply"]')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await sound(page)).toEqual({ plays: 0, playing: false })
  await round.getByRole('button', { name: study.en.faces.playAgain, exact: true }).click()
  await expect.poll(async () => (await sound(page)).plays).toBe(1)
  // Nor does a line of his own as it's shown.
  const show = bar(page, 'Show the Khmer')
  for (let i = 0; i < pack.notes.length && !(await show.isVisible()); i++) {
    await bar(page, SHOW).click()
    await bar(page, 'Got it').click()
    await expect(bar(page, SHOW)).toBeVisible()
  }
  await show.click()
  await expect(bar(page, 'Got it')).toBeVisible()
  await page.waitForTimeout(500)
  expect((await sound(page)).plays).toBe(1)

  await page.goto(`/play/part/${talk.id}`)
  const mine = bar(page, study.en.dialogue.showMyLine)
  await expect(bar(page, study.en.dialogue.start).or(mine)).toBeVisible()
  await page.waitForTimeout(500)
  expect(await sound(page)).toEqual({ plays: 0, playing: false })
  // Start is a tap for sound; to show his own line isn't.
  if (!(await mine.isVisible())) await bar(page, study.en.dialogue.start).click()
  await expect(mine).toBeVisible({ timeout: 20_000 })
  const { plays } = await sound(page)
  await mine.click()
  await expect(bar(page, study.en.dialogue.goOn)).toBeVisible()
  await page.waitForTimeout(500)
  expect(await sound(page)).toEqual({ plays, playing: false })
})

test('a set helps a newcomer on the first evening: five of its phrases are shown, then asked, and the next time come others', async ({ page }) => {
  await start(page)
  await page.goto(`/packs/${pack.id}`)
  const warmed = () => page.evaluate(() => localStorage.getItem('kd-play-packs') ?? '')
  const play = async (steps: WarmUpStep[]) => {
    for (const [i, s] of steps.entries()) {
      await expect(through(page)).toHaveAttribute('aria-valuenow', String(i))
      await taskIs(page, s)
      if (s.as === 'look') {
        // To hear and repeat, with nothing to answer. What only others say has the gray head of theirs.
        await expect(bar(page, 'Got it')).toHaveCount(0)
        await expect(page.locator('[data-task="look"]')).toHaveAttribute('data-tone', s.note.dir === 'L' ? 'theirs' : 'given')
        await expect(warmUp(page).getByText(s.note.r, { exact: true }).first()).toBeVisible()
        await bar(page, 'Next').click()
        continue
      }
      await bar(page, SHOW).click()
      await bar(page, isDialogue(s.note) ? 'Next' : 'Got it').click()
    }
  }
  await page.getByRole('button', { name: 'Warm up' }).click()
  const first = dealt([])
  expect(first.filter((s) => s.as === 'look')).toHaveLength(5)
  // He closes it in the middle: this set isn't behind him yet, and nothing he has seen is shown as new again.
  await play(first.slice(0, 4))
  await page.getByRole('button', { name: 'Close' }).click()
  expect(await warmed()).not.toContain(pack.id)
  await page.reload()
  await page.getByRole('button', { name: 'Warm up' }).click()
  const shown = first.slice(0, 4).filter((s) => s.as === 'look').map((s) => s.note.id)
  const asked = first.slice(0, 5).filter((s) => s.as !== 'look').map((s) => s.note.id)
  const second = dealt([], shown, asked)
  expect(second.filter((s) => s.as === 'look' && shown.includes(s.note.id))).toEqual([])
  await play(second)
  const n = second.filter((s) => s.as !== 'look' && !isDialogue(s.note)).length
  await expect(page.getByText(`${n} of ${n}`, { exact: true })).toBeVisible()
  expect(await warmed()).toContain(pack.id)
  expect(await storedEvents(page)).toEqual([]) // a game, no review
})

test('a set he has opened has all its sounds without a signal, slow ones too, and says which lines he hears', async ({ page, context }) => {
  await start(page)
  await seedAnswers(page, listen(tenIds))
  await page.goto(`/packs/${pack.id}`)
  const saved = () => page.evaluate(async () => (await (await caches.open('kd-audio')).keys()).map((r) => r.url.split('/').at(-1)!))
  const needs = new Set(packSounds(deck, pack))
  for (const n of pack.notes.map(noteById)) {
    if (isDialogue(n)) for (const l of n.lines) needs.add(l.audioSlow)
    else needs.add(noteAudio(n, saidToHim(pack, n) ? 'listen' : 'say').slow)
  }
  await expect.poll(async () => { const has = await saved(); return [...needs].filter((f) => !has.includes(f)) }, { timeout: 30_000 }).toEqual([])
  // Single words come last.
  await expect.poll(async () => { const n = (await saved()).length; await page.waitForTimeout(700); return (await saved()).length - n }, { timeout: 30_000 }).toBe(0)
  const row = (id: string) => page.locator(`li[data-note-id="${id}"]`)
  await expect(row(said[0].id)).toContainText('you hear')
  await expect(row(said[0].id)).toContainText(`${study.en.faces.youCouldSay}: ${said[0].reply!.r}`)
  await expect(row(his[0].id)).not.toContainText(/you (hear|(could )?say)/i)
  await context.setOffline(true)
  await row(said[0].id).getByRole('button').click()
  await page.waitForTimeout(700)
  await expect(page.getByText(/isn’t saved on your device/)).toHaveCount(0)

  // And so does the round.
  const silent = page.getByText(study.en.faces.noSoundOffline)
  await page.getByRole('button', { name: 'Warm up' }).click()
  for (const s of dealt(tenIds).filter((x) => x.as !== 'part')) {
    await taskIs(page, s)
    if (s.as !== 'say') await warmUp(page).getByRole('button', { name: 'slow' }).first().click()
    await bar(page, SHOW).click()
    await warmUp(page).getByRole('button', { name: /slow/ }).last().click()
    await page.waitForTimeout(150)
    await expect(silent).toHaveCount(0)
    await bar(page, 'Got it').click()
  }
  await expect(silent).toHaveCount(0)
})

test('the number drill opened from a set leads back to it, also after another kind of number', async ({ page }) => {
  await start(page)
  await page.goto(`${EN}/packs/phone-at-work`)
  await page.getByRole('main').locator('a[href="/drill/phones"]').click()
  await expect(page).toHaveURL(`${EN}/drill/phones`)
  await page.getByRole('radio', { name: enapp.km.numbers.short.times, exact: true }).click()
  await expect(page).toHaveURL(`${EN}/drill/times`)
  await page.getByRole('button', { name: common.km.close }).click()
  await expect(page).toHaveURL(`${EN}/packs/phone-at-work`)
})

test('Today offers another set the next day, and the same one all day', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(5))
  const card = page.getByRole('main').locator('a[href^="/packs/"]')
  const offered = async () => (await expect(card).toHaveCount(1), card.getAttribute('href'))
  const first = await offered()
  await page.reload()
  expect(await offered()).toBe(first)
  await page.clock.install({ time: Date.now() + 86_400_000 })
  await page.reload()
  expect(await offered()).not.toBe(first)
})

test('learn ten of a set next: start right away, or undo', async ({ page }) => {
  await start(page)
  await page.goto(`/packs/${pack.id}`)
  await page.getByRole('button', { name: 'Learn 10 of these next' }).click()
  await expect(page.getByText('Up next: 10 phrases')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start now' })).toHaveAttribute('href', '/study')
  await expect(page.locator('li[data-note-id]').getByText('next', { exact: true })).toHaveCount(10)
  await expect.poll(async () => (await storedEvents(page)).filter((e) => e.kind === 'prioritize').length).toBe(10)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Learn 10 of these next' })).toBeVisible()
  await expect.poll(async () => (await storedEvents(page)).filter((e) => e.kind === 'prioritize').length).toBe(0)
})

test('a phrase opened from a set swipes through the set, and Back is where he was', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(20))
  await page.goto(`/packs/${pack.id}`)
  const row = page.locator(`li[data-note-id="${pack.notes[12]}"]`)
  await row.scrollIntoViewIfNeeded()
  await row.getByRole('link').click()
  await expect(page.getByText(`13 / ${pack.notes.length}`)).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(`${ORIGIN}/phrases/${pack.notes[13]}`)
  await page.goBack()
  await expect(page.locator(`li[data-note-id="${pack.notes[13]}"]`)).toBeInViewport()
  // Opened afresh, it starts at the top.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('link', { name: new RegExp(`^${pack.title}`) }).click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('Sweet texts: one line at a time, to copy into a chat', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const texts = deck.packs!.find((p) => p.send)!
  const notes = texts.notes.map(noteById)
  await trackSound(page)
  await start(page)
  await seedAnswers(page, firstCards(20))
  await page.goto(`/packs/${texts.id}`)
  await expect(page.getByRole('button', { name: 'Warm up' })).toHaveCount(0)
  const card = page.getByRole('main').locator('section').first()
  const seen: string[] = []
  // All of them come up, met or not, before any comes back.
  for (let i = 0; i < notes.length; i++) {
    const script = (await card.locator('[lang=km]').textContent())!
    const note = notes.find((n) => n.km === script)!
    seen.push(note.id)
    if (i === 0) {
      const phrase = card.getByRole('button', { name: note.r, exact: true })
      await expect(phrase).toBeVisible()
      // A phrase like any other: its words open, and a word its sheet, which Back closes.
      await phrase.click()
      // What gets copied stays right under the phrase, above its words.
      expect((await card.locator('[lang=km]').boundingBox())!.y).toBeLessThan((await card.getByRole('group').boundingBox())!.y)
      await card.getByRole('button', { name: new RegExp(`^${note.words[0].r}\\b`) }).last().click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.goBack()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(card.locator('[lang=km]')).toHaveCount(1)
      await card.getByRole('button', { name: 'Copy' }).click()
      await expect(card.getByRole('button', { name: 'Copied' })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(note.km)
    }
    await card.getByRole('button', { name: 'Another' }).click()
    await expect(card.getByRole('button', { name: 'Copy' })).toBeVisible()
  }
  expect(new Set(seen).size).toBe(notes.length)

  // Browsers inside other apps refuse the clipboard: it's copied another way, or the button says that it can't.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
  })
  await card.getByRole('button', { name: 'Copy' }).click()
  await expect(card.getByRole('button', { name: 'Copied' })).toBeFocused()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await card.locator('[lang=km]').textContent())
  await page.evaluate(() => void (document.execCommand = () => false))
  await card.getByRole('button', { name: 'Another' }).click()
  await card.getByRole('button', { name: 'Copy' }).click()
  await expect(card.getByRole('button', { name: 'Can’t copy' })).toBeVisible()

  // The next line comes up in silence: he mustn't hear the last one under it.
  await card.getByRole('button', { name: /^Play / }).click()
  await expect.poll(async () => (await sound(page)).playing).toBe(true)
  await card.getByRole('button', { name: 'Another' }).click()
  expect((await sound(page)).playing).toBe(false)
})

test('Your part: his role in a conversation, then all of it, and the next one on top of the list', async ({ page }) => {
  await start(page)
  await seedAnswers(page, firstCards(450))
  const mine = [...deck.notes].filter((n): n is Dialogue => isDialogue(n) && firstCards(450).includes(`${n.id}:listen`) && n.practice?.turn !== undefined)
  await page.goto('/play/part')
  const rows = page.getByRole('main').getByRole('listitem')
  await expect(rows).toHaveCount(mine.length)
  await expect(rows.first()).toContainText(mine[0].en)
  await expect(rows.first()).toContainText(play.en.part.yourLines(mine[0].lines.filter((l) => l.you).length))
  await rows.first().getByRole('link').click()

  const line = mine[0].lines.find((l) => l.you)!
  await expect(page.getByText('Your turn', { exact: true }).last()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(line.cue ?? `“${line.en}”`, { exact: true })).toBeVisible()
  await expect(page.locator('svg[data-art]')).toHaveCount(0)
  // A screen reader hears what he wants to say, not only that it's his turn.
  await expect(page.getByRole('status').filter({ hasText: 'Your turn' })).toContainText(line.cue ?? line.en)
  await playThrough(page)
  await expect(heading(page, 'The whole conversation')).toBeFocused()
  await expect(page.getByText(play.en.round.justForFun)).toBeVisible()

  await page.getByRole('button', { name: 'Again', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Your part' })).toBeVisible()
  await playThrough(page)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page).toHaveURL(`${ORIGIN}/play/part`)
  // The one he has played is at the end now.
  await expect(rows.first()).toContainText(mine[1].en)
  await expect(rows.last()).toContainText(mine[0].en)
})

test('a conversation’s page offers his part, met or not; closing returns there', async ({ page }) => {
  await start(page)
  await page.goto(`/phrases/${talk.id}`)
  await page.getByRole('button', { name: 'Play your part' }).click()
  await expect(page).toHaveURL(`${ORIGIN}/play/part/${talk.id}`)
  // The page he came from has the transcript too: wait until it's gone.
  await expect(page.getByRole('region', { name: 'Your part' })).toBeVisible()
  await playThrough(page)
  await expect(page.getByRole('button', { name: 'Again', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(`${ORIGIN}/phrases/${talk.id}`)
  expect(await storedEvents(page)).toEqual([])
})

test('Say English: his part in an English conversation', async ({ page }) => {
  await page.goto(`${EN}/`)
  await page.getByRole('dialog', { name: intro.km.first.label }).getByRole('button', { name: intro.km.skip }).click()
  await seedAnswers(page, firstCards(200, deckEn))
  await page.goto(`${EN}/play/part`)
  const first = page.getByRole('main').getByRole('listitem').first()
  await expect(first).toContainText(deckEn.notes.find((n) => n.practice?.turn !== undefined)!.km)
  await first.getByRole('link').click()
  await playThrough(page, study.km.dialogue)
  await expect(heading(page, play.km.part.whole)).toBeVisible()
  await page.getByRole('button', { name: common.km.close }).click()
  await expect(page).toHaveURL(`${EN}/play/part`)
})
