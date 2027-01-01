import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { freshFirst, lately, LATELY_MAX, mostKept, remember, seeded, shuffle } from '@web/lib/play/round'

const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `p${i + from}` }))
const names = (xs: { id: string }[]) => xs.map((x) => x.id)

/** A phone's localStorage. */
function storage() {
  const data = new Map<string, string>()
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}
let store: ReturnType<typeof storage>
beforeEach(() => vi.stubGlobal('localStorage', (store = storage())))
afterEach(() => vi.unstubAllGlobals())

describe('seeded chance', () => {
  it('the same seed shuffles the same way, another one differently; nothing is lost and the list stays as it was', () => {
    const items = ids(20)
    expect(shuffle(items, seeded(7))).toEqual(shuffle(items, seeded(7)))
    expect(shuffle(items, seeded(7))).not.toEqual(shuffle(items, seeded(8)))
    expect(new Set(shuffle(items, seeded(7)))).toEqual(new Set(items))
    expect(items).toEqual(ids(20))
  })
})

describe('not lately', () => {
  it('each game remembers its own last 60, the latest last, each once', () => {
    remember('prices', 'a', 'b')
    remember('prices', 'a')
    remember('packs', 'z')
    expect(lately('prices')).toEqual(['b', 'a'])
    expect(lately('packs')).toEqual(['z'])
    remember('prices', ...names(ids(LATELY_MAX)))
    expect(lately('prices')).toEqual(names(ids(LATELY_MAX)))
  })

  it('what he has played in Your part keeps its mark far longer, and so does what the sets have asked', () => {
    const played = names(ids(61))
    for (const id of played) remember('part', id)
    expect(lately('part')).toEqual(played)
    remember('part', ...names(ids(mostKept('part'), 100)))
    expect(lately('part')).toHaveLength(200)
    expect(mostKept('asked')).toBeGreaterThan(62 * 5)
  })

  it('works without storage, or with something else in it', () => {
    store.data.set('kd-play-part', '{"a":1}')
    expect(lately('part')).toEqual([])
    store.data.set('kd-play-part', '[1,"a"')
    expect(lately('part')).toEqual([])
    vi.stubGlobal('localStorage', undefined)
    expect(lately('part')).toEqual([])
    expect(() => remember('part', 'a')).not.toThrow()
  })

  it('brings what he hasn’t had lately first, then what he had longest ago', () => {
    const used = ['p3', 'p1', 'gone', 'p2']
    for (const seed of [1, 2, 3]) {
      const order = names(freshFirst(ids(8), used, seeded(seed)))
      expect(new Set(order.slice(0, 5))).toEqual(new Set(['p0', 'p4', 'p5', 'p6', 'p7']))
      expect(order.slice(5)).toEqual(['p3', 'p1', 'p2'])
    }
  })

  it('two rounds in a row from 25 phrases share none', () => {
    const first = freshFirst(ids(25), lately('packs'), seeded(1)).slice(0, 10)
    remember('packs', ...names(first))
    const second = freshFirst(ids(25), lately('packs'), seeded(2)).slice(0, 10)
    expect(names(second).filter((id) => names(first).includes(id))).toEqual([])
  })
})
