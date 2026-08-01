/**
 * Deciding how much of the change goes back in dollars and how much in lira.
 *
 * The objective is two-tiered, and the order matters:
 *
 *   1. return as much as the drawer legitimately allows  (minimize `kept`)
 *   2. then hand over as few notes as possible
 *   3. then, on a genuine tie, hold on to the dollars
 *
 * Ranked on note count alone the winner would always be "give back nothing" —
 * zero notes, perfect score. Hence tier 1 first.
 *
 * `kept` is bounded by [0, 4999] whenever the drawer can make the amount: that
 * is the 5,000 L rounding, which by design goes to the shop. Anything above
 * that means a note is missing, which is a drawer problem, not a rounding
 * decision — so the UI is expected to say so out loud instead of quietly
 * pocketing it.
 */

import { LBP_STEP, type Drawer } from './denominations.ts'
import {
  breakdown,
  buildNoteTable,
  ceilToReachable,
  floorToReachable,
  isReachable,
  tallyCount,
  type NoteTable,
  type NoteTally,
} from './notes.ts'

/** Ceiling on the USD side of the search, so a nonsense input can't spin. */
const MAX_USD_SEARCH = 100_000

export type ChangeStatus =
  | { readonly kind: 'owed'; readonly shortfallLira: number }
  | { readonly kind: 'exact' }
  | { readonly kind: 'change'; readonly changeLira: number }

export function classifyChange(changeLira: number): ChangeStatus {
  if (changeLira < 0) return { kind: 'owed', shortfallLira: -changeLira }
  if (changeLira === 0) return { kind: 'exact' }
  return { kind: 'change', changeLira }
}

export interface Split {
  /** Whole dollars handed over. */
  readonly usdGiven: number
  /** Lira handed over. Always a multiple of 5,000 and never more than owed. */
  readonly lbpGiven: number
  readonly usdNotes: readonly NoteTally[]
  readonly lbpNotes: readonly NoteTally[]
  /** Lira value of the USD side. */
  readonly usdLira: number
  /** Lira value of everything handed over. */
  readonly totalGivenLira: number
  /** Owed minus handed over. Never negative. */
  readonly kept: number
  /** Physical notes changing hands. */
  readonly noteCount: number
  /** False when the drawer can't build the requested USD amount. */
  readonly feasible: boolean
  /** True when `kept` exceeds plain rounding, i.e. a note is missing. */
  readonly shortOnNotes: boolean
}

/** The alternative where you hand over slightly more than owed to clear a gap. */
export interface Overshoot {
  readonly usdGiven: number
  readonly lbpGiven: number
  readonly usdNotes: readonly NoteTally[]
  readonly lbpNotes: readonly NoteTally[]
  readonly totalGivenLira: number
  /** Handed over minus owed. Always positive. */
  readonly overpay: number
  readonly noteCount: number
}

export interface SplitContext {
  readonly changeLira: number
  readonly rate: number
  readonly drawer: Drawer
  /** Most whole dollars that can be handed over without exceeding the change. */
  readonly maxUsd: number
  readonly usdTable: NoteTable
  readonly lbpTable: NoteTable
}

/**
 * Build the DP tables for one transaction. Rebuild this when the change amount,
 * the rate or the drawer changes — not on every keystroke of an unrelated field.
 */
export function createSplitContext(
  changeLira: number,
  rate: number,
  drawer: Drawer,
): SplitContext {
  const safeChange = Number.isFinite(changeLira) && changeLira > 0 ? Math.floor(changeLira) : 0
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1
  const maxUsd = Math.min(Math.floor(safeChange / safeRate), MAX_USD_SEARCH)

  // Headroom above the change so an overshoot option exists to be found.
  const lbpCeiling = safeChange + Math.max(...drawer.lbp, LBP_STEP)

  return {
    changeLira: safeChange,
    rate: safeRate,
    drawer,
    maxUsd,
    usdTable: buildNoteTable(drawer.usd, 1, maxUsd),
    lbpTable: buildNoteTable(drawer.lbp, LBP_STEP, lbpCeiling),
  }
}

/** Work out the whole payout for a chosen USD amount. */
export function evaluateSplit(ctx: SplitContext, requestedUsd: number): Split {
  const usdGiven = clamp(Math.floor(requestedUsd), 0, ctx.maxUsd)
  const usdLira = usdGiven * ctx.rate
  const usdNotes = breakdown(ctx.usdTable, usdGiven)

  const remainder = ctx.changeLira - usdLira
  const target = Math.floor(remainder / LBP_STEP) * LBP_STEP
  const lbpGiven = floorToReachable(ctx.lbpTable, target)
  const lbpNotes = breakdown(ctx.lbpTable, lbpGiven) ?? []

  const totalGivenLira = usdLira + lbpGiven
  const kept = ctx.changeLira - totalGivenLira

  return {
    usdGiven,
    lbpGiven,
    usdNotes: usdNotes ?? [],
    lbpNotes,
    usdLira,
    totalGivenLira,
    kept,
    noteCount: tallyCount(usdNotes ?? []) + tallyCount(lbpNotes),
    feasible: usdNotes !== null,
    shortOnNotes: kept >= LBP_STEP,
  }
}

/** Lower is better, compared left to right. */
function score(split: Split): readonly [number, number, number] {
  return [split.kept, split.noteCount, split.usdGiven]
}

function isBetter(candidate: Split, incumbent: Split | null): boolean {
  if (incumbent === null) return true
  const a = score(candidate)
  const b = score(incumbent)
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i] as number
    const right = b[i] as number
    if (left !== right) return left < right
  }
  return false
}

/** The recommended payout: most returned, then fewest notes, then least USD out. */
export function bestSplit(ctx: SplitContext): Split {
  let best: Split | null = null

  for (let usd = 0; usd <= ctx.maxUsd; usd += 1) {
    if (!isReachable(ctx.usdTable, usd)) continue
    const candidate = evaluateSplit(ctx, usd)
    if (isBetter(candidate, best)) best = candidate
  }

  return best ?? evaluateSplit(ctx, 0)
}

/**
 * When the drawer can't make the lira side, the cheapest way to hand over
 * slightly more than owed instead of keeping the difference. Null when the
 * split already works or no larger amount is buildable.
 */
export function overshootFor(ctx: SplitContext, split: Split): Overshoot | null {
  if (!split.shortOnNotes) return null

  const remainder = ctx.changeLira - split.usdLira
  const target = Math.floor(remainder / LBP_STEP) * LBP_STEP
  const over = ceilToReachable(ctx.lbpTable, target + LBP_STEP)
  if (over === null) return null

  const lbpNotes = breakdown(ctx.lbpTable, over)
  if (lbpNotes === null) return null

  const totalGivenLira = split.usdLira + over
  const overpay = totalGivenLira - ctx.changeLira
  if (overpay <= 0) return null

  return {
    usdGiven: split.usdGiven,
    lbpGiven: over,
    usdNotes: split.usdNotes,
    lbpNotes,
    totalGivenLira,
    overpay,
    noteCount: tallyCount(split.usdNotes) + tallyCount(lbpNotes),
  }
}

/**
 * Step the USD amount, landing only on values the drawer can actually build.
 * With a full drawer this is plain +/- stepping; it only skips when notes are
 * switched off, so the stepper can never show an amount you can't hand over.
 */
export function stepUsd(ctx: SplitContext, current: number, delta: number): number {
  const target = clamp(Math.floor(current) + delta, 0, ctx.maxUsd)

  if (delta >= 0) {
    for (let v = target; v <= ctx.maxUsd; v += 1) {
      if (isReachable(ctx.usdTable, v)) return v
    }
  }

  for (let v = Math.min(target, ctx.maxUsd); v >= 0; v -= 1) {
    if (isReachable(ctx.usdTable, v)) return v
  }

  return 0
}

/** Snap an arbitrary USD amount onto something the drawer can build. */
export function snapUsd(ctx: SplitContext, value: number): number {
  const target = clamp(Math.floor(value), 0, ctx.maxUsd)
  if (isReachable(ctx.usdTable, target)) return target
  return stepUsd(ctx, target, 0)
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}
