import { describe, expect, it } from 'vitest'
import { LBP_NOTES, LBP_STEP, USD_NOTES } from './denominations.ts'
import {
  breakdown,
  buildNoteTable,
  ceilToReachable,
  floorToReachable,
  isReachable,
  noteCount,
  tallyCount,
  tallyTotal,
} from './notes.ts'

const lbpTable = (notes: readonly number[], max: number) => buildNoteTable(notes, LBP_STEP, max)
const usdTable = (notes: readonly number[], max: number) => buildNoteTable(notes, 1, max)

/**
 * Independent shortest-path reference. Deliberately a different shape from the
 * DP under test, so a shared indexing mistake can't hide in both.
 */
function bfsMinNotes(denominations: readonly number[], amount: number): number {
  if (amount === 0) return 0
  if (denominations.length === 0) return Infinity

  const seen = new Set<number>([0])
  let frontier = [0]
  let notes = 0

  while (frontier.length > 0 && notes < 200) {
    notes += 1
    const next: number[] = []
    for (const value of frontier) {
      for (const denomination of denominations) {
        const reached = value + denomination
        if (reached > amount || seen.has(reached)) continue
        if (reached === amount) return notes
        seen.add(reached)
        next.push(reached)
      }
    }
    frontier = next
  }

  return Infinity
}

describe('breakdown with a full drawer', () => {
  it('names the notes for a lira amount', () => {
    const table = lbpTable(LBP_NOTES, 1_000_000)
    expect(breakdown(table, 70_000)).toEqual([
      { note: 50_000, count: 1 },
      { note: 20_000, count: 1 },
    ])
  })

  it('names the notes for a dollar amount', () => {
    const table = usdTable(USD_NOTES, 200)
    expect(breakdown(table, 97)).toEqual([
      { note: 50, count: 1 },
      { note: 20, count: 2 },
      { note: 5, count: 1 },
      { note: 1, count: 2 },
    ])
  })

  it('returns an empty breakdown for zero', () => {
    const table = lbpTable(LBP_NOTES, 100_000)
    expect(breakdown(table, 0)).toEqual([])
    expect(noteCount(table, 0)).toBe(0)
  })
})

describe('breakdown integrity', () => {
  it('always sums to exactly the amount it claims', () => {
    const table = lbpTable(LBP_NOTES, 2_000_000)
    for (let amount = 0; amount <= 2_000_000; amount += LBP_STEP) {
      const tallies = breakdown(table, amount)
      expect(tallies).not.toBeNull()
      expect(tallyTotal(tallies!)).toBe(amount)
      expect(tallyCount(tallies!)).toBe(noteCount(table, amount))
    }
  })

  it('only ever uses notes that are in the drawer', () => {
    const available = [100_000, 20_000]
    const table = lbpTable(available, 1_000_000)
    for (let amount = 0; amount <= 1_000_000; amount += LBP_STEP) {
      const tallies = breakdown(table, amount)
      if (tallies === null) continue
      for (const tally of tallies) {
        expect(available).toContain(tally.note)
      }
      expect(tallyTotal(tallies)).toBe(amount)
    }
  })
})

describe('minimum note counts', () => {
  it('matches an independent shortest-path search for lira', () => {
    const table = lbpTable(LBP_NOTES, 1_500_000)
    for (let amount = 0; amount <= 1_500_000; amount += LBP_STEP) {
      expect(noteCount(table, amount)).toBe(bfsMinNotes([...LBP_NOTES], amount))
    }
  })

  it('matches an independent search for dollars', () => {
    const table = usdTable(USD_NOTES, 250)
    for (let amount = 0; amount <= 250; amount += 1) {
      expect(noteCount(table, amount)).toBe(bfsMinNotes([...USD_NOTES], amount))
    }
  })

  it('stays optimal when notes are missing, where greedy would not be', () => {
    // Greedy on {100k, 60k, 50k} for 120k takes 100k then stalls; optimal is 60k x2.
    const table = lbpTable([100_000, 60_000, 50_000], 500_000)
    expect(noteCount(table, 120_000)).toBe(2)
    expect(breakdown(table, 120_000)).toEqual([{ note: 60_000, count: 2 }])
  })

  it('matches an independent search across many drawer states', () => {
    const subsets: number[][] = []
    for (let mask = 1; mask < 1 << LBP_NOTES.length; mask += 1) {
      subsets.push(LBP_NOTES.filter((_, i) => (mask & (1 << i)) !== 0))
    }
    for (const subset of subsets) {
      const table = lbpTable(subset, 600_000)
      for (let amount = 0; amount <= 600_000; amount += LBP_STEP) {
        expect(noteCount(table, amount)).toBe(bfsMinNotes(subset, amount))
      }
    }
  })
})

describe('reachability', () => {
  it('reports amounts the drawer cannot build', () => {
    const table = lbpTable([100_000, 50_000], 1_000_000)
    expect(isReachable(table, 150_000)).toBe(true)
    expect(isReachable(table, 70_000)).toBe(false)
    expect(noteCount(table, 70_000)).toBe(Infinity)
    expect(breakdown(table, 70_000)).toBeNull()
  })

  it('rejects amounts that are not a whole number of steps', () => {
    const table = lbpTable(LBP_NOTES, 500_000)
    expect(isReachable(table, 72_300)).toBe(false)
  })

  it('floors to the nearest buildable amount, never above', () => {
    const table = lbpTable([100_000, 50_000], 1_000_000)
    expect(floorToReachable(table, 70_000)).toBe(50_000)
    expect(floorToReachable(table, 150_000)).toBe(150_000)
    expect(floorToReachable(table, 40_000)).toBe(0)
    expect(floorToReachable(table, -5)).toBe(0)
  })

  it('ceils to the nearest buildable amount, never below', () => {
    const table = lbpTable([100_000, 50_000], 1_000_000)
    expect(ceilToReachable(table, 70_000)).toBe(100_000)
    expect(ceilToReachable(table, 150_000)).toBe(150_000)
    expect(ceilToReachable(table, 5_000_000)).toBeNull()
  })

  it('handles an empty drawer', () => {
    const table = lbpTable([], 500_000)
    expect(noteCount(table, 0)).toBe(0)
    expect(isReachable(table, 5_000)).toBe(false)
    expect(floorToReachable(table, 500_000)).toBe(0)
    expect(ceilToReachable(table, 5_000)).toBeNull()
  })
})
