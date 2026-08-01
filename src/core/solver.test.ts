import { describe, expect, it } from 'vitest'
import { FULL_DRAWER, LBP_STEP, toggleNote, type Drawer } from './denominations.ts'
import { isReachable, tallyTotal } from './notes.ts'
import {
  bestSplit,
  classifyChange,
  createSplitContext,
  evaluateSplit,
  overshootFor,
  snapUsd,
  stepUsd,
  type Split,
  type SplitContext,
} from './solver.ts'

const RATE = 90_000

/** Deterministic PRNG, so a failing case is always reproducible. */
function lcg(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

const contextFor = (changeLira: number, drawer: Drawer = FULL_DRAWER, rate = RATE) =>
  createSplitContext(changeLira, rate, drawer)

function assertInvariants(ctx: SplitContext, split: Split): void {
  expect(split.totalGivenLira).toBeLessThanOrEqual(ctx.changeLira)
  expect(split.kept).toBeGreaterThanOrEqual(0)
  expect(split.kept).toBe(ctx.changeLira - split.totalGivenLira)
  expect(split.lbpGiven % LBP_STEP).toBe(0)
  expect(split.usdLira).toBe(split.usdGiven * ctx.rate)
  expect(tallyTotal(split.usdNotes)).toBe(split.usdGiven)
  expect(tallyTotal(split.lbpNotes)).toBe(split.lbpGiven)
  for (const tally of split.usdNotes) expect(ctx.drawer.usd).toContain(tally.note)
  for (const tally of split.lbpNotes) expect(ctx.drawer.lbp).toContain(tally.note)
}

describe('classifyChange', () => {
  it('separates owed, exact and change', () => {
    expect(classifyChange(-200_000)).toEqual({ kind: 'owed', shortfallLira: 200_000 })
    expect(classifyChange(0)).toEqual({ kind: 'exact' })
    expect(classifyChange(8_800_000)).toEqual({ kind: 'change', changeLira: 8_800_000 })
  })
})

describe('the counter example: 200,000 L bill, $100 handed over', () => {
  const changeLira = 100 * RATE - 200_000
  const ctx = contextFor(changeLira)

  it('owes 8,800,000 L of change', () => {
    expect(changeLira).toBe(8_800_000)
    expect(ctx.maxUsd).toBe(97)
  })

  it('settles the change exactly, keeping nothing', () => {
    const split = bestSplit(ctx)
    assertInvariants(ctx, split)
    expect(split.kept).toBe(0)
    expect(split.totalGivenLira).toBe(8_800_000)
    expect(split.shortOnNotes).toBe(false)
  })

  it('honours a manually chosen $80, putting the rest in lira', () => {
    const split = evaluateSplit(ctx, 80)
    assertInvariants(ctx, split)
    expect(split.usdGiven).toBe(80)
    expect(split.lbpGiven).toBe(1_600_000)
    expect(split.kept).toBe(0)
  })

  it('cannot be talked into handing over more USD than the change is worth', () => {
    const split = evaluateSplit(ctx, 500)
    expect(split.usdGiven).toBe(97)
    assertInvariants(ctx, split)
  })
})

describe('bestSplit optimality', () => {
  const cases = [8_800_000, 1_000_000, 45_000, 5_000, 90_000, 12_345_000, 250_000]

  it('is never beaten by any hand-picked USD amount', () => {
    for (const changeLira of cases) {
      const ctx = contextFor(changeLira)
      const best = bestSplit(ctx)
      for (let usd = 0; usd <= ctx.maxUsd; usd += 1) {
        if (!isReachable(ctx.usdTable, usd)) continue
        const candidate = evaluateSplit(ctx, usd)
        const beaten =
          candidate.kept < best.kept ||
          (candidate.kept === best.kept && candidate.noteCount < best.noteCount)
        expect(beaten).toBe(false)
      }
    }
  })

  it('never hands back more than plain rounding with a full drawer', () => {
    for (let changeLira = 5_000; changeLira <= 3_000_000; changeLira += 7_331) {
      const ctx = contextFor(changeLira)
      const split = bestSplit(ctx)
      assertInvariants(ctx, split)
      expect(split.kept).toBeLessThan(LBP_STEP)
      expect(split.shortOnNotes).toBe(false)
    }
  })

  it('holds the dollars when two splits tie on notes and on what is kept', () => {
    const ctx = contextFor(8_800_000)
    const best = bestSplit(ctx)
    for (let usd = 0; usd < best.usdGiven; usd += 1) {
      if (!isReachable(ctx.usdTable, usd)) continue
      const candidate = evaluateSplit(ctx, usd)
      const ties = candidate.kept === best.kept && candidate.noteCount === best.noteCount
      expect(ties).toBe(false)
    }
  })
})

describe('rounding always favours the shop', () => {
  it('drops a sub-5,000 remainder rather than rounding up', () => {
    // 3,700 L of change: below the smallest note, so nothing goes back.
    const ctx = contextFor(3_700)
    const split = bestSplit(ctx)
    expect(split.lbpGiven).toBe(0)
    expect(split.usdGiven).toBe(0)
    expect(split.kept).toBe(3_700)
  })

  it('rounds 47,300 down to 45,000', () => {
    const ctx = contextFor(47_300)
    const split = bestSplit(ctx)
    expect(split.lbpGiven).toBe(45_000)
    expect(split.kept).toBe(2_300)
  })

  it('never hands over more than is owed, across a full sweep', () => {
    for (let changeLira = 0; changeLira <= 500_000; changeLira += 137) {
      const ctx = contextFor(changeLira)
      const split = bestSplit(ctx)
      expect(split.totalGivenLira).toBeLessThanOrEqual(changeLira)
    }
  })
})

describe('a drawer that is missing notes', () => {
  const sparse: Drawer = { usd: [100, 50, 20, 10, 5, 1], lbp: [100_000, 50_000] }

  it('flags when it cannot make the lira side', () => {
    const ctx = contextFor(8_800_000, sparse)
    const split = evaluateSplit(ctx, 97)
    assertInvariants(ctx, split)
    expect(split.lbpGiven).toBe(50_000)
    expect(split.kept).toBe(20_000)
    expect(split.shortOnNotes).toBe(true)
  })

  it('offers overpaying as a way out of the gap', () => {
    const ctx = contextFor(8_800_000, sparse)
    const split = evaluateSplit(ctx, 97)
    const overshoot = overshootFor(ctx, split)
    expect(overshoot).not.toBeNull()
    expect(overshoot!.lbpGiven).toBe(100_000)
    expect(overshoot!.overpay).toBe(30_000)
    expect(overshoot!.totalGivenLira).toBe(ctx.changeLira + 30_000)
  })

  it('offers no overshoot when the split already works', () => {
    const ctx = contextFor(8_800_000)
    expect(overshootFor(ctx, bestSplit(ctx))).toBeNull()
  })

  it('routes around the gap on its own when it can', () => {
    const ctx = contextFor(8_800_000, sparse)
    const split = bestSplit(ctx)
    assertInvariants(ctx, split)
    expect(split.kept).toBe(0)
    expect(split.shortOnNotes).toBe(false)
  })

  it('copes with no lira at all in the drawer', () => {
    const ctx = contextFor(8_800_000, { usd: [100, 50, 20, 10, 5, 1], lbp: [] })
    const split = bestSplit(ctx)
    assertInvariants(ctx, split)
    expect(split.lbpGiven).toBe(0)
    expect(split.usdGiven).toBe(97)
    expect(split.kept).toBe(70_000)
  })

  it('copes with no dollars at all in the drawer', () => {
    const ctx = contextFor(450_000, { usd: [], lbp: [100_000, 50_000, 20_000, 10_000, 5_000] })
    const split = bestSplit(ctx)
    assertInvariants(ctx, split)
    expect(split.usdGiven).toBe(0)
    expect(split.lbpGiven).toBe(450_000)
    expect(split.kept).toBe(0)
  })

  it('copes with a completely empty drawer', () => {
    const ctx = contextFor(450_000, { usd: [], lbp: [] })
    const split = bestSplit(ctx)
    assertInvariants(ctx, split)
    expect(split.totalGivenLira).toBe(0)
    expect(split.kept).toBe(450_000)
  })
})

describe('the USD stepper', () => {
  it('steps by one and by five with a full drawer', () => {
    const ctx = contextFor(8_800_000)
    expect(stepUsd(ctx, 80, 1)).toBe(81)
    expect(stepUsd(ctx, 80, -1)).toBe(79)
    expect(stepUsd(ctx, 80, 5)).toBe(85)
    expect(stepUsd(ctx, 80, -5)).toBe(75)
  })

  it('clamps at both ends', () => {
    const ctx = contextFor(8_800_000)
    expect(stepUsd(ctx, 97, 5)).toBe(97)
    expect(stepUsd(ctx, 0, -5)).toBe(0)
  })

  it('skips amounts the drawer cannot build', () => {
    // Only $20s and $100s: reachable amounts are multiples of 20.
    const ctx = contextFor(8_800_000, { usd: [100, 20], lbp: [...FULL_DRAWER.lbp] })
    expect(stepUsd(ctx, 40, 1)).toBe(60)
    expect(stepUsd(ctx, 60, -1)).toBe(40)
    expect(stepUsd(ctx, 0, 1)).toBe(20)
  })

  it('only ever lands somewhere the drawer can build', () => {
    const ctx = contextFor(8_800_000, { usd: [50, 20], lbp: [...FULL_DRAWER.lbp] })
    let value = 0
    for (const delta of [1, 5, 5, -1, 5, -5, 1, 1, -5]) {
      value = stepUsd(ctx, value, delta)
      expect(isReachable(ctx.usdTable, value)).toBe(true)
      expect(evaluateSplit(ctx, value).feasible).toBe(true)
    }
  })

  it('snaps an arbitrary amount onto something buildable', () => {
    const ctx = contextFor(8_800_000, { usd: [100, 20], lbp: [...FULL_DRAWER.lbp] })
    expect(snapUsd(ctx, 45)).toBe(60)
    expect(snapUsd(ctx, 40)).toBe(40)
    expect(snapUsd(ctx, -10)).toBe(0)
    expect(snapUsd(ctx, 10_000)).toBe(80)
  })
})

describe('drawer editing', () => {
  it('removes and restores a note, keeping the canonical order', () => {
    const without20k = toggleNote(FULL_DRAWER, 'lbp', 20_000)
    expect(without20k.lbp).toEqual([100_000, 50_000, 10_000, 5_000])

    const restored = toggleNote(without20k, 'lbp', 20_000)
    expect(restored.lbp).toEqual([100_000, 50_000, 20_000, 10_000, 5_000])
  })
})

describe('randomised transactions', () => {
  it('upholds every invariant across a thousand drawers and amounts', () => {
    const random = lcg(20_260_801)

    for (let trial = 0; trial < 1_000; trial += 1) {
      const drawer: Drawer = {
        usd: FULL_DRAWER.usd.filter(() => random() > 0.25),
        lbp: FULL_DRAWER.lbp.filter(() => random() > 0.25),
      }
      const rate = 85_000 + Math.floor(random() * 10_000)
      const changeLira = Math.floor(random() * 5_000_000)

      const ctx = createSplitContext(changeLira, rate, drawer)
      const split = bestSplit(ctx)
      assertInvariants(ctx, split)

      const overshoot = overshootFor(ctx, split)
      if (overshoot !== null) {
        expect(overshoot.overpay).toBeGreaterThan(0)
        expect(overshoot.totalGivenLira).toBe(ctx.changeLira + overshoot.overpay)
        expect(tallyTotal(overshoot.lbpNotes)).toBe(overshoot.lbpGiven)
        for (const tally of overshoot.lbpNotes) expect(drawer.lbp).toContain(tally.note)
      }

      if (drawer.usd.length > 0 && drawer.lbp.includes(LBP_STEP)) {
        expect(split.kept).toBeLessThan(LBP_STEP)
      }
    }
  })
})
