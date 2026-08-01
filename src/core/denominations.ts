/**
 * Physical cash in circulation in Lebanon.
 *
 * There are no USD coins and no 1,000 L note, so the smallest thing that can
 * actually change hands is $1 or 5,000 L. Every amount this app hands back has
 * to be buildable from these two lists.
 */

/** USD notes, in dollars, largest first. */
export const USD_NOTES = [100, 50, 20, 10, 5, 1] as const

/** LBP notes, in lira, largest first. */
export const LBP_NOTES = [100_000, 50_000, 20_000, 10_000, 5_000] as const

/** The smallest lira note, and therefore the granularity of any LBP payout. */
export const LBP_STEP = 5_000

export type UsdNote = (typeof USD_NOTES)[number]
export type LbpNote = (typeof LBP_NOTES)[number]

/**
 * Which notes are currently in the drawer. A note absent from a set is one
 * you've run out of, and the solver will not use it.
 */
export interface Drawer {
  usd: readonly number[]
  lbp: readonly number[]
}

export const FULL_DRAWER: Drawer = {
  usd: [...USD_NOTES],
  lbp: [...LBP_NOTES],
}

/** Toggle one note in or out of the drawer, keeping the canonical order. */
export function toggleNote(drawer: Drawer, currency: 'usd' | 'lbp', note: number): Drawer {
  const all: readonly number[] = currency === 'usd' ? USD_NOTES : LBP_NOTES
  const current = drawer[currency]
  const next = current.includes(note)
    ? current.filter((n) => n !== note)
    : all.filter((n) => n === note || current.includes(n))
  return { ...drawer, [currency]: next }
}

/** Guard against stale or hand-edited localStorage payloads. */
export function sanitizeDrawer(value: unknown): Drawer {
  if (typeof value !== 'object' || value === null) return FULL_DRAWER
  const raw = value as Partial<Record<'usd' | 'lbp', unknown>>
  const clean = (input: unknown, all: readonly number[]): number[] => {
    if (!Array.isArray(input)) return [...all]
    return all.filter((note) => input.includes(note))
  }
  return {
    usd: clean(raw.usd, USD_NOTES),
    lbp: clean(raw.lbp, LBP_NOTES),
  }
}
