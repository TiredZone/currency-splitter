/**
 * Minimum-note breakdowns over whatever is actually in the drawer.
 *
 * Greedy (take the biggest note that fits, repeat) is optimal for the full USD
 * and LBP note sets, but that property does not survive notes being switched
 * off, and "we're out of 20s" is the exact case this app exists for. So this is
 * a proper unbounded coin-change DP. It costs microseconds and it is never
 * subtly wrong.
 */

/** Sentinel for "no combination of the available notes makes this amount". */
const UNREACHABLE = 0x7fffffff

/** Refuse to build a table beyond this, so a fat-fingered input can't hang the UI. */
const MAX_TABLE_UNITS = 500_000

export interface NoteTally {
  readonly note: number
  readonly count: number
}

export interface NoteTable {
  /** Size of one DP unit, in the currency's base units (1 dollar, or 5,000 lira). */
  readonly unit: number
  /** Denominations available, largest first, in the currency's base units. */
  readonly denominations: readonly number[]
  /** Highest amount the table covers, in base units. */
  readonly maxAmount: number
  /** minNotes[u] — notes needed to make u units, or UNREACHABLE. */
  readonly minNotes: Int32Array
  /** choice[u] — denomination (in units) taken first in the optimal solution. */
  readonly choice: Int32Array
  /** floorReachable[u] — largest reachable unit count <= u. Always >= 0. */
  readonly floorReachable: Int32Array
  /** ceilReachable[u] — smallest reachable unit count >= u, or -1 if none. */
  readonly ceilReachable: Int32Array
}

const get = (array: Int32Array, index: number): number => array[index] as number

/**
 * Build the DP table for one currency.
 *
 * @param denominations available notes in base units (e.g. [100, 50, 20, 10, 5, 1])
 * @param unit          base units per DP unit (1 for USD dollars, 5,000 for lira)
 * @param maxAmount     highest amount to cover, in base units
 */
export function buildNoteTable(
  denominations: readonly number[],
  unit: number,
  maxAmount: number,
): NoteTable {
  const requestedUnits = Math.max(0, Math.floor(maxAmount / unit))
  const maxUnits = Math.min(requestedUnits, MAX_TABLE_UNITS)

  const denomUnits = denominations
    .filter((d) => d > 0 && d % unit === 0)
    .map((d) => d / unit)
    .filter((d) => d <= MAX_TABLE_UNITS)
    .sort((a, b) => b - a)

  const size = maxUnits + 1
  const minNotes = new Int32Array(size).fill(UNREACHABLE)
  const choice = new Int32Array(size).fill(-1)
  minNotes[0] = 0

  for (let u = 1; u <= maxUnits; u += 1) {
    let best = UNREACHABLE
    let bestDenom = -1
    for (const d of denomUnits) {
      if (d > u) continue
      const prev = get(minNotes, u - d)
      if (prev === UNREACHABLE) continue
      if (prev + 1 < best) {
        best = prev + 1
        bestDenom = d
      }
    }
    minNotes[u] = best
    choice[u] = bestDenom
  }

  const floorReachable = new Int32Array(size)
  let lastReachable = 0
  for (let u = 0; u <= maxUnits; u += 1) {
    if (get(minNotes, u) !== UNREACHABLE) lastReachable = u
    floorReachable[u] = lastReachable
  }

  const ceilReachable = new Int32Array(size).fill(-1)
  let nextReachable = -1
  for (let u = maxUnits; u >= 0; u -= 1) {
    if (get(minNotes, u) !== UNREACHABLE) nextReachable = u
    ceilReachable[u] = nextReachable
  }

  return {
    unit,
    denominations: denomUnits.map((d) => d * unit),
    maxAmount: maxUnits * unit,
    minNotes,
    choice,
    floorReachable,
    ceilReachable,
  }
}

const inRange = (table: NoteTable, amount: number): boolean =>
  Number.isFinite(amount) && amount >= 0 && amount <= table.maxAmount && amount % table.unit === 0

/** Notes needed for an exact amount, or Infinity if the drawer can't make it. */
export function noteCount(table: NoteTable, amount: number): number {
  if (!inRange(table, amount)) return Infinity
  const value = get(table.minNotes, amount / table.unit)
  return value === UNREACHABLE ? Infinity : value
}

export function isReachable(table: NoteTable, amount: number): boolean {
  return Number.isFinite(noteCount(table, amount))
}

/**
 * Which notes to physically hand over, largest first.
 * Returns null when the drawer can't make the amount exactly.
 */
export function breakdown(table: NoteTable, amount: number): NoteTally[] | null {
  if (!inRange(table, amount)) return null

  const counts = new Map<number, number>()
  let remaining = amount / table.unit

  while (remaining > 0) {
    const denom = get(table.choice, remaining)
    if (denom <= 0) return null
    const note = denom * table.unit
    counts.set(note, (counts.get(note) ?? 0) + 1)
    remaining -= denom
  }

  return [...counts.entries()]
    .map(([note, count]) => ({ note, count }))
    .sort((a, b) => b.note - a.note)
}

/** Largest amount the drawer can make that is at most `amount`. Always >= 0. */
export function floorToReachable(table: NoteTable, amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0
  const capped = Math.min(amount, table.maxAmount)
  const units = Math.floor(capped / table.unit)
  return get(table.floorReachable, units) * table.unit
}

/** Smallest amount the drawer can make that is at least `amount`, or null. */
export function ceilToReachable(table: NoteTable, amount: number): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null
  if (amount > table.maxAmount) return null
  const units = Math.ceil(amount / table.unit)
  if (units > table.maxAmount / table.unit) return null
  const found = get(table.ceilReachable, units)
  return found < 0 ? null : found * table.unit
}

/** Total value of a breakdown — used to assert that it says what it does. */
export function tallyTotal(tallies: readonly NoteTally[]): number {
  return tallies.reduce((sum, t) => sum + t.note * t.count, 0)
}

/** Total number of physical notes in a breakdown. */
export function tallyCount(tallies: readonly NoteTally[]): number {
  return tallies.reduce((sum, t) => sum + t.count, 0)
}
