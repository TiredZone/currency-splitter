/**
 * Canonicalization, parsing and formatting.
 *
 * Every amount that gets stored or compared is an integer: lira as whole lira,
 * dollars as whole cents. Floats are only ever produced at the very last step,
 * for display. A rounding error here is money out of the till, so the rule is
 * absolute — no float arithmetic on a value anything else depends on.
 */

export const DEFAULT_RATE = 90_000

/** Sanity bounds on the manually entered rate, to catch a fat-fingered entry. */
export const MIN_RATE = 1
export const MAX_RATE = 10_000_000

export type Currency = 'LBP' | 'USD'

/**
 * Parse a lira amount. Accepts grouping separators and the "k"/"m" shorthand
 * people actually use at a counter, so "200k", "200,000" and "200000" are the
 * same thing. Returns null for anything it can't read.
 */
export function parseLira(input: string): number | null {
  const cleaned = input.trim().toLowerCase().replace(/[,\s_]/g, '')
  if (cleaned === '') return 0

  const match = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(cleaned)
  if (!match) return null

  const [, digits, suffix] = match
  if (digits === undefined) return null

  const multiplier = suffix === 'm' ? 1_000_000 : suffix === 'k' ? 1_000 : 1
  const value = Number(digits) * multiplier
  if (!Number.isFinite(value) || value < 0) return null
  if (value > Number.MAX_SAFE_INTEGER) return null

  return Math.round(value)
}

/**
 * Parse a dollar amount into whole cents. Accepts "97", "97.78", "97.7" and
 * grouping separators. Returns null for anything it can't read.
 */
export function parseUsdCents(input: string): number | null {
  const cleaned = input.trim().replace(/[,\s_$]/g, '')
  if (cleaned === '') return 0

  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(cleaned)
  if (!match) return null

  const [, whole, frac] = match
  if ((whole === undefined || whole === '') && (frac === undefined || frac === '')) return null

  const dollars = whole === undefined || whole === '' ? 0 : Number(whole)
  const cents = frac === undefined || frac === '' ? 0 : Number(frac.padEnd(2, '0'))
  if (!Number.isFinite(dollars) || !Number.isFinite(cents)) return null

  const total = dollars * 100 + cents
  if (total > Number.MAX_SAFE_INTEGER) return null

  return total
}

/** Convert whole cents to lira at the given rate. */
export function usdCentsToLira(cents: number, rate: number): number {
  return Math.round((cents * rate) / 100)
}

/** Convert whole dollars to lira at the given rate. Always exact. */
export function usdToLira(dollars: number, rate: number): number {
  return dollars * rate
}

/** Convert lira to dollars for display only. Never feed this back into the math. */
export function liraToUsd(lira: number, rate: number): number {
  return lira / rate
}

/** "8,800,000" */
export function formatLira(lira: number): string {
  return Math.round(lira).toLocaleString('en-US')
}

/** "8,800,000 L" */
export function formatLiraWithUnit(lira: number): string {
  return `${formatLira(lira)} L`
}

/** "$97.78" — rounds to the nearest cent for display. */
export function formatUsd(dollars: number): string {
  const sign = dollars < 0 ? '-' : ''
  const abs = Math.abs(dollars)
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** "$97" — for whole-dollar amounts, where cents would be noise. */
export function formatWholeUsd(dollars: number): string {
  return `$${Math.round(dollars).toLocaleString('en-US')}`
}

/** Compact note label: 100000 -> "100k", 5000 -> "5k". */
export function formatLiraNote(note: number): string {
  if (note >= 1_000_000 && note % 1_000_000 === 0) return `${note / 1_000_000}m`
  if (note >= 1_000 && note % 1_000 === 0) return `${note / 1_000}k`
  return formatLira(note)
}

/**
 * Group the integer part of a half-typed amount, so "200000" reads back as
 * "200,000" while it's being entered. Anything it can't confidently parse is
 * returned untouched — an input field is no place to argue with the user.
 *
 * The "k"/"m" shorthand is deliberately left alone: "200k" is already clearer
 * than "200,000" would be, and regrouping it mid-word fights the typing.
 */
export function groupAmountInput(raw: string): string {
  const cleaned = raw.replace(/,/g, '')
  const match = /^(\d*)(\.\d*)?([km])?$/i.exec(cleaned)
  if (match === null) return raw

  const [, digits = '', decimals = '', suffix = ''] = match
  if (digits.length < 4) return cleaned

  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + decimals + suffix
}

/** Clamp a parsed rate into something that can't silently destroy a transaction. */
export function sanitizeRate(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_RATE
  const rounded = Math.round(numeric)
  if (rounded < MIN_RATE || rounded > MAX_RATE) return DEFAULT_RATE
  return rounded
}
