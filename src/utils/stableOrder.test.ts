import { describe, expect, it } from 'vitest'
import { stableOrder } from './stableOrder'

describe('stableOrder (a list never moves its rows by itself)', () => {
  it('is the given order the first time', () => {
    expect(stableOrder(undefined, ['b', 'a', 'c'])).toEqual(['b', 'a', 'c'])
  })
  it('keeps every row where it was when the data comes in another order (「使用」 swaps the starred clip)', () => {
    // shown: a (plays), b. 「使用」 on b: the route now lists b first (the starred one), a after it.
    expect(stableOrder(['a', 'b'], ['b', 'a'])).toEqual(['a', 'b'])
  })
  it('puts a new row last (「追加」: the new clip is the starred one, first in the data)', () => {
    expect(stableOrder(['a', 'b'], ['c', 'a', 'b'])).toEqual(['a', 'b', 'c'])
    expect(stableOrder(['a', 'b'], ['d', 'c', 'b', 'a'])).toEqual(['a', 'b', 'd', 'c'])
  })
  it('drops a row that is gone and leaves the others in place (「外す」)', () => {
    expect(stableOrder(['a', 'b', 'c'], ['c', 'a'])).toEqual(['a', 'c'])
    expect(stableOrder(['a'], [])).toEqual([])
  })
  it('never lists a name twice', () => {
    expect(stableOrder(undefined, ['a', 'a', 'b'])).toEqual(['a', 'b'])
    expect(stableOrder(['a'], ['b', 'b', 'a'])).toEqual(['a', 'b'])
  })
})
