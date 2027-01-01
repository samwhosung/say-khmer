import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { DEFAULT_SETTINGS, type StudyEvent } from '../../src/shared/api'
import { face, isDaily, isDialogue, practicePrereqs, type CardKind, type Deck, type Note } from '../../src/shared/content'
import { asideOf } from '../../src/web/lib/aside'
import cards from '../../src/web/lib/i18n/cards'
import common from '../../src/web/lib/i18n/common'
import phrases from '../../src/web/lib/i18n/phrases'
import study from '../../src/web/lib/i18n/study'
import { deck, deckEn, escapeRe, expect, gotIt, ORIGIN, seedAnswers, start, storedEvents, studyCounts, test } from './helpers'

// Every card says what to do before anything else is read (decisions/0024): its head, in both apps.

const DAY = 86_400_000
const ORIGINS = { km: ORIGIN, en: ORIGIN.replace('//', '//en.') }
type App = keyof typeof ORIGINS
const DECKS: Record<App, Deck> = { km: deck, en: deckEn }

const seen = (cardId: string, days: number[]): StudyEvent[] => days.map((x) => ({ id: randomUUID(), cardId, kind: 'review', rating: 3, at: Date.now() - x * DAY, deviceId: 'seed' }))
/** Seen twice, a while ago: due today. What an answer card builds on isn't, and has rested: it would hold it back. */
const due = (d: Deck, note: Note, kind: CardKind): StudyEvent[] => [
  ...seen(`${note.id}:${kind}`, [20, 18]),
  ...(kind === 'reply' ? practicePrereqs(note, kind, (id) => d.notes.find((n) => n.id === id)).flatMap((id) => seen(id, [40, 39, 20, 5])) : []),
]

/** Study for someone with these answers, `fresh` new phrases and no automatic sound. */
async function open(page: Page, course: App, events: StudyEvent[], { fresh = 0, hints = true, autoplay = false } = {}) {
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<title>seed</title>' }))
  await page.goto(`${ORIGINS[course]}/__seed`)
  await page.evaluate(
    ({ events, value, hints }) =>
      new Promise<void>((done, no) => {
        const r = indexedDB.open('khmer-daily', 1)
        r.onupgradeneeded = () => {
          r.result.createObjectStore('events', { keyPath: 'id' })
          for (const s of ['deck', 'settings', 'meta']) r.result.createObjectStore(s)
          r.result.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true })
        }
        r.onerror = () => no(r.error)
        r.onsuccess = () => {
          const tx = r.result.transaction(['events', 'settings'], 'readwrite')
          tx.objectStore('events').clear()
          for (const e of events) tx.objectStore('events').put({ ...e, synced: false })
          tx.objectStore('settings').put({ value, updatedAt: Date.now(), dirty: false }, 'current')
          tx.oncomplete = () => (r.result.close(), done())
        }
        localStorage.setItem('kd-intro-seen', '1')
        if (!hints) for (const what of ['reply', 'tap']) localStorage.setItem(`kd-task-seen-${what}`, '1')
      }),
    { events, hints, value: { ...DEFAULT_SETTINGS, autoplay, minutesPerDay: 0, newPerDay: fresh, practicePerDay: 0, topics: [] } },
  )
  await page.goto(`${ORIGINS[course]}/study`)
}

for (const [course, d] of [['km', deck], ['en', deckEn]] as const)
  test(`Say ${course === 'km' ? 'Khmer' : 'English'}: every kind of front shows its task, and a screen reader hears it first`, async ({ page }) => {
    test.setTimeout(120_000)
    const t = cards[course === 'km' ? 'en' : 'km']
    const s = study[course === 'km' ? 'en' : 'km']
    const byPos = d.notes.filter((n) => !n.adult && !n.topic).sort((a, b) => a.pos - b.pos)
    const used = new Set<string>()
    const one = (ok: (n: Note) => boolean) => {
      const n = byPos.find((x) => !used.has(x.id) && ok(x))!
      for (const id of [n.id, n.reply?.noteId, ...(n.lines ?? []).map((l) => l.noteId)]) if (id) used.add(id)
      return n
    }
    const wanted = [
      { task: 'talk', kind: 'listen', note: one((n) => isDialogue(n)) },
      { task: 'reply', kind: 'reply', note: one((n) => isDaily(n, 'reply') && n.practice?.reply !== undefined) },
      { task: 'listen', kind: 'listen', note: one((n) => n.dir.includes('L') && !n.lines) },
      { task: 'say', kind: 'say', note: one((n) => n.dir.includes('S') && !n.lines) },
    ] as const

    const events = wanted.flatMap(({ kind, note }) => due(d, note, kind))
    await open(page, course, events)

    const head = page.locator('[data-task]')
    const bar = page.locator('footer').getByRole('button')
    const left = new Set<string>(wanted.map((w) => w.task))
    for (let i = 0; i < 25 && left.size; i++) {
      await expect(bar.first()).toBeVisible()
      const task = (await head.getAttribute('data-task')) as keyof typeof t.show
      const hears = page.getByRole('main').getByRole('heading', { level: 1 })
      const { verb, line, back } = t.tasks[task]
      await expect(head.getByText(verb, { exact: true })).toBeVisible()
      await expect(head.getByText(line, { exact: true })).toBeVisible()
      await expect(head).toHaveAttribute('data-tone', { listen: 'theirs', talk: 'theirs', say: 'given', reply: 'own' }[task as string]!)
      await expect(hears).toBeFocused()
      await expect(hears).toHaveText(new RegExp(`^${(task === 'say' ? t.tasks.say.ask : verb).replace(/[?.]/g, '\\$&')}`))
      await expect(bar).toContainText(t.show[task])
      // One sentence the first time an answer card comes up, not to translate it.
      if (task === 'reply') await expect(page.getByText(t.first[task], { exact: true })).toHaveCount(left.has(task) ? 1 : 0)
      // His place in the talk, still empty.
      if (task === 'reply') await expect(page.getByRole('main').getByText(s.dialogue.you, { exact: true })).toBeVisible()
      left.delete(task)
      await page.keyboard.press('Space')
      await expect(bar).toHaveCount(2)
      // The answer side keeps the question. What "Got it" means where many answers are right is said to a screen reader too.
      await expect(head.getByText(back, { exact: true })).toBeVisible()
      if (task !== 'listen' && task !== 'say') await expect(hears).toContainText(back)
      await page.keyboard.press('2')
      // Still missing some at the end of the session? Then say which, below.
      if (left.size) await expect(bar.or(page.getByRole('heading', { name: s.end.complete }))).toHaveCount(1)
      if (!(await bar.count())) break
    }
    expect([...left], 'kinds that never came up').toEqual([])
  })

test('a first look: the big button is where it always is, as wide as ever, and a fast thumb sends nothing away', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 616 })
  await start(page)
  await page.goto('/study')
  const big = page.locator('footer').getByRole('button')
  const progress = page.getByRole('progressbar')
  const boxes = []
  for (let i = 0, look = true; look; i++) {
    await expect(big).toHaveCount(1)
    look = await big.filter({ hasText: 'Next' }).isVisible()
    boxes.push(await big.boundingBox())
    if (!look) break
    // The top row is the same one from card to card: its bar glides on.
    if (!i) await progress.evaluate((e) => e.setAttribute('data-first', ''))
    else await expect(progress).toHaveAttribute('data-first', '')
    const phrase = await page.getByRole('main').getByRole('heading', { level: 1 }).innerText()
    await page.waitForTimeout(400) // the bar's guard against double taps
    await page.mouse.click(40, boxes[0]!.y + 30) // a thumb on the left, where "Not yet" would be
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).not.toHaveText(phrase)
  }
  expect(boxes.length).toBeGreaterThan(1)
  for (const b of boxes) expect(b).toEqual(boxes[0])
  expect(await storedEvents(page), 'nothing was answered').toEqual([])
})

// A phone of today with the browser's bars around the page. It used to count as a small one, with the drawing squeezed in beside the
// play button and, on some phrases, a line above it that said nothing.
test('the drawing stands on top wherever a phrase is shown whole, and every new phrase begins the same way', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 })
  await start(page)
  await page.goto('/study')
  const main = page.getByRole('main')
  const onTop = async (where: string) => {
    const art = (await main.locator('svg[data-art]').first().boundingBox())!
    const words = (await main.locator('.text-accent').first().boundingBox())!
    const sound = (await main.getByRole('button', { name: /^Play “/ }).first().boundingBox())!
    expect(art.y + art.height, where).toBeLessThanOrEqual(words.y)
    expect(words.y + words.height, where).toBeLessThanOrEqual(sound.y)
    expect(Math.abs(art.x + art.width / 2 - 180), where).toBeLessThan(2)
    return Math.round(art.y)
  }
  const tops = new Set<number>()
  const next = page.locator('footer').getByRole('button', { name: study.en.firstLook.next })
  await expect(next).toBeVisible()
  for (let i = 0; i < 4 && (await page.locator('[data-task="look"]').count()); i++) {
    await page.waitForTimeout(400) // it rises into its place; also the bar's guard against double taps
    tops.add(await onTop(`first look ${i + 1}`))
    await expect(main.locator('[data-cue]').filter({ hasText: /you say this|anyone/ })).toHaveCount(0)
    await next.click()
    await expect.poll(async () => (await next.count()) === 0 || (await main.locator('svg[data-art]').count()) > 0).toBe(true)
  }
  expect(tops.size, 'the same place on every one').toBe(1)
  await page.goto('/phrases/how-much')
  await onTop('phrase page')
})

/** In the ⋯ menu of a first look, and only there. */
async function iKnowThisOne(page: Page) {
  await page.getByRole('button', { name: study.en.topBar.more }).click()
  // One he also says is still asked for once: the line under it must not promise two weeks of rest.
  await page.getByRole('dialog').getByRole('button', { name: `${study.en.more.known} ${study.en.more.knownSay}` }).click()
}

test('a first look: “I know this one” is an ordinary Easy, isn’t asked again today, and Undo takes it back', async ({ page }) => {
  await start(page)
  await page.goto('/study')
  await expect(page.locator('[data-task="look"]').getByText('New phrase')).toBeVisible()
  const phrase = await page.getByRole('main').getByRole('heading', { level: 1 }).innerText()
  expect(phrase).toMatch(/^New phrase\. /) // for a screen reader
  const before = await studyCounts(page)
  await iKnowThisOne(page)
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).not.toHaveText(phrase)
  const [event, ...rest] = await storedEvents(page)
  expect(rest).toEqual([])
  expect(event).toMatchObject({ kind: 'review', rating: 4 })
  // Not a card to learn today: it comes back in a week or two.
  await expect.poll(async () => (await studyCounts(page)).learning).toBe(0)
  // It says that it's done, like the other rows of that menu, and its own Undo is for this.
  const message = page.getByRole('status').filter({ hasText: study.en.toast.known })
  await message.getByRole('button', { name: 'Undo' }).click()
  await expect(message).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(phrase)
  expect(await storedEvents(page)).toEqual([])
  expect(await studyCounts(page)).toEqual(before)
})

test('a phrase he said he knows is asked once on its Say side: his Got it there is an Easy', async ({ page }) => {
  await start(page)
  const known = deck.notes.filter((n) => n.dir === 'LS' && !n.adult).sort((a, b) => a.pos - b.pos).slice(0, 20)
  await seedAnswers(page, known.map((n) => `${n.id}:listen`), 2, 4)
  await page.goto('/study')
  const said = async () => (await storedEvents(page)).filter((e) => e.cardId.endsWith(':say'))
  for (let i = 0; i < 6 && !(await said()).length; i++) await gotIt(page)
  await expect.poll(async () => (await said())[0]?.rating).toBe(4)
})

// ---------------------------------------------------------------- tap anything

const byPos = (d: Deck) => d.notes.filter((n) => !n.adult && !n.topic).sort((a, b) => a.pos - b.pos)
const isPhrase = (n: Note) => !n.lines
const CARDS = [
  { name: 'a new phrase', kind: 'listen', look: true, pick: (n: Note) => isPhrase(n) && n.dir.includes('L') && !!n.reply && !!n.note?.some((s) => !('t' in s)) },
  { name: 'Listen', kind: 'listen', pick: (n: Note) => isPhrase(n) && n.dir.includes('L') && !!n.reply && n.words.length > 2 && !!n.note?.some((s) => !('t' in s)) },
  { name: 'a conversation', kind: 'listen', pick: (n: Note) => isDialogue(n) && n.lines.length > 2 },
  { name: 'Say this', kind: 'say', pick: (n: Note) => isPhrase(n) && n.dir.includes('S') && !!n.lead?.answers && n.words.length > 1 },
  { name: 'Say this, with another way', kind: 'say', pick: (n: Note) => isPhrase(n) && n.dir.includes('S') && !!n.same?.length },
  { name: 'Say this, one word', kind: 'say', pick: (n: Note) => isPhrase(n) && n.dir.includes('S') && !n.r.includes(' ') },
  { name: 'Answer them', kind: 'reply', pick: (n: Note) => isDaily(n, 'reply') && n.practice?.reply !== undefined && !!n.reply?.noteId && n.id !== 'hello' },
] as const

/** To the answer side of this card; a new phrase begins with it. */
async function answerSide(page: Page, course: App) {
  const head = page.locator('[data-task]')
  await expect(head).toBeVisible()
  if ((await head.getAttribute('data-task')) === 'look') return
  await page.waitForTimeout(400) // the bar's guard against double taps
  await page.locator('footer').getByRole('button').click()
  await expect(head.getByText(cards[course === 'km' ? 'en' : 'km'].tasks[(await head.getAttribute('data-task')) as 'say'].back, { exact: true })).toBeVisible()
}

for (const course of ['km', 'en'] as const)
  for (const { name, kind, pick, ...rest } of CARDS)
    test(`Say ${course === 'km' ? 'Khmer' : 'English'}, ${name}: every phrase opens its words, and every word its sheet`, async ({ page }) => {
      test.setTimeout(90_000)
      const d = DECKS[course]
      const look = 'look' in rest
      const note = look ? { ...byPos(d)[0], ...byPos(d).find(pick)! } : byPos(d).find(pick)
      test.skip(!note, 'the deck has no such card')
      const n = note!
      await open(page, course, look ? [{ id: randomUUID(), cardId: `${n.id}:listen`, kind: 'prioritize', at: Date.now() - 1000, deviceId: 'seed' }] : due(d, n, kind), { fresh: look ? 1 : 0 })
      await answerSide(page, course)
      const main = page.getByRole('main')
      const lang = course === 'km' ? 'en' : 'km'
      const t = phrases[lang]
      const sheet = page.getByRole('dialog')
      const chips = (within = main) => within.getByRole('group', { name: t.search.words }).getByRole('button')
      const sheetOf = async (open: () => Promise<void>, where: string) => {
        await open()
        await expect(sheet, where).toBeVisible()
        await expect(sheet.getByRole('link'), `${where}: nothing leads away`).toHaveCount(0)
        await page.keyboard.press('2') // the card's keys wait: this would be Got it
        await page.keyboard.press('Escape')
        await expect(sheet, where).toHaveCount(0)
      }
      const everyChip = async (where: string) => {
        const all = await chips().all()
        expect(all.length, where).toBeGreaterThan(0)
        for (const chip of all) await sheetOf(() => chip.click(), `${where}: ${await chip.innerText()}`)
      }

      // The phrase the card is about: its words are open already, also where it's only one.
      const hero = kind === 'reply' ? n.reply! : n
      if (!isDialogue(n)) {
        await expect(chips()).toHaveCount(Math.max(1, hero.words!.length))
        await everyChip(hero.r)
      }

      // What has to be there, by the deck: whoever's line it is.
      const find = (id?: string) => d.notes.find((x) => x.id === id)
      const wanted = isDialogue(n) ? n.lines : kind === 'reply' ? [n] : [...(n.reply ? [n.reply] : []), ...(kind === 'say' && find(n.lead?.answers) ? [find(n.lead?.answers)!] : [])]
      for (const { r } of wanted) await expect(main.getByRole('button', { name: r, exact: true }).first(), r).toHaveAttribute('aria-expanded')
      if (kind === 'say' && n.same?.length) await expect(main.getByText(study[lang].faces.alsoWorks, { exact: true })).toBeVisible()

      const closed = main.locator('button[aria-expanded]')
      const own = isDialogue(n) ? 0 : await chips().count()
      for (let i = 0; i < (await closed.count()); i++) {
        const phrase = closed.nth(i)
        const r = await phrase.innerText()
        await expect(phrase).toHaveAttribute('aria-expanded', 'false')
        await phrase.click()
        await expect(phrase, r).toHaveAttribute('aria-expanded', 'true')
        // One is open at a time.
        await expect(main.locator('button[aria-expanded=true]')).toHaveCount(1)
        await expect.poll(() => chips().count(), { message: r }).toBeGreaterThan(own)
        await everyChip(r)
        await phrase.click()
        await expect(chips(), r).toHaveCount(own)
      }
      // A single word in a note goes straight to its sheet.
      for (const word of await main.locator('button[aria-haspopup=dialog]').all()) await sheetOf(() => word.click(), await word.innerText())
      // Still the same card, and nothing was answered.
      await expect(page).toHaveURL(`${ORIGINS[course]}/study`)
      expect(await page.locator('footer').getByRole('button').count()).toBe(look ? 1 : 2)
    })

for (const course of ['km', 'en'] as const)
  test(`Say ${course === 'km' ? 'Khmer' : 'English'}: on a front only the big button and the empty space show the answer, and nothing says it before`, async ({ page }) => {
    test.setTimeout(90_000)
    const d = DECKS[course]
    const f = study[course === 'km' ? 'en' : 'km'].faces
    const meaning = (x: { km: string; r: string; en: string }) => face(course, x).meaning
    const main = page.getByRole('main')
    const head = page.locator('[data-task]')
    const text = () => main.evaluate((m) => [m.textContent, ...[...m.querySelectorAll('[aria-label], [title], [alt]')].map((e) => ['aria-label', 'title', 'alt'].map((a) => e.getAttribute(a)).join(' '))].join(' | '))
    for (const { name, kind, pick, ...rest } of CARDS) {
      const n = byPos(d).find(pick)
      if (!n || 'look' in rest) continue
      await open(page, course, due(d, n, kind), { hints: false })
      await expect(head, name).toBeVisible()
      await page.waitForTimeout(400)
      const answer = kind === 'say' ? [n.r, ...(course === 'km' ? [n.km] : [])] : kind === 'reply' ? [n.reply!.r, n.reply!.km, n.reply!.en] : [meaning(n), ...(n.lines ?? []).flatMap((l) => [l.r, meaning(l)])]
      const hidden = async (when: string) => {
        const now = await text()
        for (const a of answer) expect(now, `${name}, ${when}`).not.toContain(a)
        await expect(head, `${name}, ${when}`).not.toHaveAttribute('data-one-row')
      }
      await hidden('at first')
      // Everything there is to tap, and what comes up after it.
      const done = new Set<string>()
      for (let more = true; more; ) {
        more = false
        for (const b of await main.getByRole('button').all()) {
          const label = (await b.getAttribute('aria-label')) ?? (await b.innerText())
          if (done.has(label)) continue
          done.add(label)
          more = true
          await b.click()
          if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape')
          // The last help of an answer card is what he could say, in his own language.
          if (label === f.anIdea) {
            await expect(main.getByText(meaning(n.reply!), { exact: true })).toBeVisible()
            answer.splice(0, answer.length, n.reply!.r)
          }
          await hidden(`after “${label}”`)
          break
        }
      }
      if (kind === 'reply') expect([...done], name).toEqual(expect.arrayContaining([f.showTheirs, f.anIdea]))
      const box = (await main.boundingBox())!
      await page.mouse.click(box.x + 6, box.y + box.height - 40)
      await expect(head, name).toHaveAttribute('data-one-row')
    }
  })

// ---------------------------------------------------------------- who says it

test('the answer in the box is theirs after something he said, and his after something said to him', async ({ page }) => {
  const t = phrases.en.note
  const main = page.getByRole('main')
  const both = deck.notes.find((n) => n.id === 'from-where')!
  for (const [kind, label, other, ink] of [['say', t.theirReply, t.reply, 1], ['listen', t.reply, t.theirReply, 0]] as const) {
    await open(page, 'km', due(deck, both, kind), { hints: false })
    await answerSide(page, 'km')
    await expect(main.getByText(label, { exact: true })).toBeVisible()
    await expect(main.getByText(other, { exact: true })).toHaveCount(0)
    await expect(main.locator('.their-bubble').getByRole('button', { name: both.reply!.r, exact: true })).toHaveCount(ink)
  }
})

test('a new phrase says whose it is: one only others say is theirs, with nothing to say out loud', async ({ page }) => {
  const head = page.locator('[data-task=look]')
  const main = page.getByRole('main')
  const t = phrases.en.note
  const say = cards.en.tasks.look.line
  for (const [id, line, tone, there, not] of [
    ['tuk-tuk-q', cards.en.heard, 'theirs', [t.heard, t.reply], [t.situation, t.theirReply]],
    ['eaten-yet', say, 'given', [t.heard, t.reply], [t.situation, t.theirReply]],
    // Nobody in particular says it: his own line, so the answer is theirs.
    ['thanks', say, 'given', [t.theirReply], [t.heard, t.situation, t.reply]],
    ['no-thanks', say, 'given', [t.situation, t.question], [t.heard]],
  ] as const) {
    await open(page, 'km', [{ id: randomUUID(), cardId: `${id}:listen`, kind: 'prioritize', at: Date.now() - 1000, deviceId: 'seed' }], { fresh: 1, hints: false })
    await expect(main.getByText(deck.notes.find((n) => n.id === id)!.r, { exact: true }).last(), id).toBeVisible()
    await expect(head.getByText(line, { exact: true }), id).toBeVisible()
    await expect(head, id).toHaveAttribute('data-tone', tone)
    for (const label of there) await expect(main.getByText(label, { exact: true }), `${id}: ${label}`).toBeVisible()
    for (const label of not) await expect(main.getByText(label, { exact: true }), `${id}: ${label}`).toHaveCount(0)
  }
})

// ---------------------------------------------------------------- a tap that misses, or comes twice

test('a tap beside the help, or a second one on it, never shows the answer', async ({ page }) => {
  const f = study.en.faces
  const main = page.getByRole('main')
  const head = page.locator('[data-task]')
  const note = deck.notes.find((n) => n.id === 'from-where')!
  await open(page, 'km', due(deck, note, 'listen'), { hints: false })
  await page.waitForTimeout(400)
  await main.getByRole('button', { name: f.showSpelling }).dblclick()
  await expect(main.getByRole('button', { name: note.r, exact: true })).toBeVisible()
  await expect(head).not.toHaveAttribute('data-one-row')

  await open(page, 'km', due(deck, note, 'reply'), { hints: false })
  await page.waitForTimeout(400)
  const theirs = main.locator('.their-bubble')
  const right = async () => Math.round((await theirs.boundingBox())!.x + (await theirs.boundingBox())!.width)
  const edges = [await right()]
  await main.getByText('•••').click()
  await theirs.click({ position: { x: (await theirs.boundingBox())!.width - 6, y: 30 } })
  await main.getByRole('button', { name: f.showTheirs }).dblclick()
  edges.push(await right())
  await main.getByRole('button', { name: f.anIdea }).dblclick()
  await main.getByText(note.reply!.en, { exact: true }).click()
  await expect(head).not.toHaveAttribute('data-one-row')
  // Their bubble only ever grows.
  await main.getByRole('button', { name: note.r, exact: true }).click()
  await expect(main.getByRole('group', { name: phrases.en.search.words })).toBeVisible()
  edges.push(await right())
  expect(edges).toEqual([...edges].sort((a, b) => a - b))

  // A word there says what it means, but not in which phrases it is: the answer may be one of them.
  await main.getByRole('group', { name: phrases.en.search.words }).getByRole('button').first().click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByText(note.words[0].r, { exact: true })).toBeVisible()
  await expect(sheet.getByText(/^In \d+ /)).toHaveCount(0)
  await expect(sheet.locator('button[aria-expanded]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  // Taken back after an answer, the help is still remembered.
  await page.locator('footer').getByRole('button').click()
  const marked = page.locator('footer .ring-2')
  await expect(marked).toHaveText(/Not yet/)
  await page.waitForTimeout(400)
  await marked.click()
  await page.keyboard.press('u')
  await expect(head).toHaveAttribute('data-task', 'reply')
  await page.waitForTimeout(400)
  await page.locator('footer').getByRole('button').click()
  await expect(marked).toHaveText(/Not yet/)
})

// ---------------------------------------------------------------- what is in sight

test('the words of a phrase in a note come into sight', async ({ page }) => {
  for (const [id, kind, width, height] of [['not-yet', 'say', 360, 740], ['eaten-yet', 'listen', 360, 740]] as const) {
    const note = deck.notes.find((n) => n.id === id)!
    await page.setViewportSize({ width, height })
    await open(page, 'km', due(deck, note, kind), { hints: false })
    await answerSide(page, 'km')
    const main = page.getByRole('main')
    const bit = note.note!.flatMap((s) => ('km' in s && (s.words?.length ?? 0) > 1 ? [s] : [])).at(-1)!
    await main.getByRole('button', { name: bit.r, exact: true }).last().click()
    const last = main.getByRole('group', { name: phrases.en.search.words }).last().getByRole('button').last()
    await expect(last).toBeVisible()
    await expect
      .poll(async () => {
        const [b, f] = [(await last.boundingBox())!, (await page.locator('footer').boundingBox())!]
        return b.y + b.height <= f.y - 24 // the fade
      }, { message: id })
      .toBe(true)
  }
})

test('the first card of a session has its sounds and its words without a signal', async ({ page }) => {
  const note = deck.notes.find((n) => n.id === 'from-where')!
  await open(page, 'km', due(deck, note, 'listen'), { hints: false })
  await expect(page.locator('[data-task]')).toBeVisible()
  const wanted = [note.audio, note.audioSlow, note.reply!.audio!, ...note.words.map((w) => deck.lexicon[w.km].audio ?? deck.lexicon[w.km].audioM!)]
  await expect.poll(() => page.evaluate(async (files) => {
    const cache = await caches.open('kd-audio')
    return (await Promise.all(files.map(async (f) => ((await cache.match(`/content/audio/${f}`)) ? [] : [f])))).flat()
  }, wanted)).toEqual([])
})


test('the words of the answer are in sight without scrolling, and no two buttons have one name', async ({ page }) => {
  test.setTimeout(120_000)
  const sizes = [[360, 740], [390, 844], [360, 640]] as const
  for (const [course, id, small] of [['km', 'from-where', true], ['km', 'eaten-yet', true], ['km', 'what-work', false], ['en', 'en-office-report-ready', false]] as const) {
    const n = DECKS[course].notes.find((x) => x.id === id)!
    for (const [width, height] of sizes.slice(0, small ? 3 : 2)) {
      await page.setViewportSize({ width, height })
      await open(page, course, due(DECKS[course], n, 'reply'), { hints: false })
      await answerSide(page, course)
      const main = page.getByRole('main')
      await expect(main.locator('[data-art]').or(main.locator('.his-bubble span.size-28'))).toHaveCount(n.reply!.noteId ? 1 : 0)
      await page.waitForTimeout(300) // it rises into its place
      const edge = (await page.locator('footer').boundingBox())!.y - 24 // the fade
      for (const w of n.reply!.words!.slice(0, 1)) {
        const chip = (await main.locator('.his-bubble').getByRole('button', { name: `${w.r} ${w.g}`, exact: true }).first().boundingBox())!
        expect(chip.y + chip.height, `${id} at ${width}x${height}`).toBeLessThanOrEqual(edge)
      }
      expect(await main.evaluate((m) => m.scrollTop), id).toBe(0)
    }
    const names = await page.getByRole('main').getByRole('button').evaluateAll((all) =>
      all
        // Not the word chips (a word can come twice), nor the bits of a note, which may name one of the phrases again and do the same.
        .filter((b) => !b.closest('[role=group]') && !b.closest('.bg-surface-2.divide-y'))
        .map((b) => b.getAttribute('aria-label') || (b.getAttribute('aria-labelledby')?.split(' ') ?? []).map((i) => document.getElementById(i)?.textContent).join(' ') || b.textContent),
    )
    expect(names.length).toBeGreaterThan(4)
    expect([...new Set(names)], id).toEqual(names)
  }
})

test('sideways and with big letters, what to say and every sound are in sight', async ({ page }) => {
  test.setTimeout(120_000)
  const longest = (d: Deck, ok: (n: Note) => boolean, of: (n: Note) => string) => d.notes.filter((n) => !n.adult && !n.lines && ok(n)).sort((a, b) => of(b).length - of(a).length)[0]
  for (const course of ['km', 'en'] as const) {
    const d = DECKS[course]
    const meaning = (n: Note) => face(course, n).meaning
    const question = (n: Note) => d.notes.find((x) => x.id === n.lead?.answers)
    const wanted = [
      { kind: 'say', note: longest(d, (n) => n.dir.includes('S') && !!question(n), (n) => meaning(n) + meaning(question(n)!)) },
      { kind: 'listen', note: longest(d, (n) => n.dir.includes('L'), (n) => n.r) },
      { kind: 'reply', note: longest(d, (n) => isDaily(n, 'reply') && n.practice?.reply !== undefined, (n) => n.r + n.reply!.r) },
    ] as const
    for (const { kind, note } of wanted) {
      await open(page, course, due(d, note, kind), { hints: false })
      const main = page.getByRole('main')
      const inSight = async (what: ReturnType<typeof main.locator>, where: string) => {
        await expect(what, where).toBeVisible()
        for (const [width, height] of [[740, 360], [277, 492]]) {
          await page.setViewportSize({ width, height })
          await expect
            .poll(async () => {
              const [b, f] = [await what.boundingBox(), await page.locator('footer').boundingBox()]
              const h = await page.locator('[data-task]').boundingBox()
              return b!.y >= h!.y + h!.height - 1 && b!.y + b!.height <= f!.y + 1
            }, { message: `${note.id}, ${where}, ${width}x${height}` })
            .toBe(true)
        }
      }
      const c = common[course === 'km' ? 'en' : 'km']
      if (kind === 'say') await inSight(main.getByText(asideOf(meaning(note)).say, { exact: true }), 'what to say')
      else {
        await inSight(main.getByRole('button', { name: study[course === 'km' ? 'en' : 'km'].faces.playAgain }), 'the sound')
        await inSight(main.getByRole('button', { name: new RegExp(c.slow) }), 'slow')
      }
      await answerSide(page, course)
      await inSight(main.getByRole('button', { name: phrases[course === 'km' ? 'en' : 'km'].list.play(kind === 'reply' ? note.reply!.r : note.r), exact: true }), 'the sound of the answer')
      await page.setViewportSize({ width: 360, height: 740 })
    }
  }
})

test('on every Listen card the play button has one place, before and after the spelling', async ({ page }) => {
  const long = [...deck.notes].filter((n) => !n.adult && !n.lines && n.dir.includes('L')).sort((a, b) => b.r.length - a.r.length)[0]
  const short = byPos(deck).find((n) => !n.lines && n.dir.includes('L') && !n.lead?.hear)!
  const talk = byPos(deck).find(isDialogue)!
  const play = page.getByRole('main').getByRole('button', { name: new RegExp(`^(${study.en.faces.playAgain}|${study.en.dialogue.playAll})$`) })
  for (const [width, height] of [[360, 740], [360, 640], [277, 492], [740, 360]]) {
    await page.setViewportSize({ width, height })
    const places = new Set<string>()
    for (const note of [long, short, talk]) {
      await open(page, 'km', due(deck, note, 'listen'))
      const place = async () => places.add(JSON.stringify(await play.boundingBox()))
      await expect(play).toBeVisible()
      await page.waitForTimeout(300)
      await place()
      const spell = page.getByRole('button', { name: study.en.faces.showSpelling })
      if (note === talk) continue
      await spell.click()
      await expect(page.getByRole('main').getByText(note.r, { exact: true })).toBeVisible()
      await place()
    }
    expect([...places], `${width}x${height}`).toHaveLength(1)
  }
})

test('no sound: the same line in the same place on every card, what was said comes by itself, and nothing is marked Not yet', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/content/audio/**', (r) => r.abort())
  const main = page.getByRole('main')
  const line = main.locator('[data-sound-trouble]')
  /** How far under the play button that was tried. */
  const below = async (name: string | RegExp) => {
    await expect(line).toHaveCount(1)
    await page.waitForTimeout(300)
    const [l, b] = [(await line.boundingBox())!, (await main.getByRole('button', { name }).first().boundingBox())!]
    return Math.round(l.y - b.y - b.height)
  }
  const fronts: number[] = []
  const backs: number[] = []
  for (const { kind, pick, name, ...rest } of CARDS) {
    const note = byPos(deck).find(pick)!
    if (isDialogue(note) || 'look' in rest) continue
    await open(page, 'km', due(deck, note, kind), { autoplay: true, hints: false })
    await expect(page.locator('[data-task]')).toBeVisible()
    if (kind !== 'say') {
      fronts.push(await below(study.en.faces.playAgain))
      // To read, without asking for it.
      await expect(main.getByText(note.r, { exact: true }), name).toBeVisible()
    }
    await answerSide(page, 'km')
    backs.push(await below(new RegExp(`^${escapeRe(phrases.en.list.play((kind === 'reply' ? note.reply! : note).r))}$`)))
    // No message over the head, and Space is still Got it.
    await expect(page.getByRole('status').filter({ hasText: 'Can’t load' })).toHaveCount(1)
    await expect(page.locator('footer .ring-2')).toHaveCount(0)
  }
  for (const places of [fronts, backs]) expect(Math.max(...places) - Math.min(...places)).toBeLessThanOrEqual(4)

  // A phrase in the box: under its own play button too, and above its words.
  const answer = byPos(deck).find(CARDS[3].pick)!
  const question = deck.notes.find((n) => n.id === answer.lead!.answers)!
  await open(page, 'km', due(deck, answer, 'say'), { hints: false })
  await answerSide(page, 'km')
  await main.getByRole('button', { name: question.r, exact: true }).click()
  const box = main.locator('.their-bubble')
  await expect(box.locator('[data-sound-trouble]')).toBeVisible()
  await page.waitForTimeout(300)
  const [play, said, words] = [(await box.getByRole('button', { name: phrases.en.list.play(question.r) }).boundingBox())!, (await box.locator('[data-sound-trouble]').boundingBox())!, (await box.getByRole('group', { name: phrases.en.search.words }).boundingBox())!]
  expect(said.y).toBeGreaterThanOrEqual(play.y + play.height)
  expect(words.y).toBeGreaterThanOrEqual(said.y + said.height)
})
