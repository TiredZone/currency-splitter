import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RATE,
  formatLira,
  formatLiraNote,
  formatUsd,
  groupAmountInput,
  parseLira,
  parseUsdCents,
  sanitizeRate,
  usdCentsToLira,
  usdToLira,
} from './money.ts'

describe('parseLira', () => {
  it('reads plain digits', () => {
    expect(parseLira('200000')).toBe(200_000)
  })

  it('reads grouping separators and stray whitespace', () => {
    expect(parseLira('200,000')).toBe(200_000)
    expect(parseLira(' 1 500 000 ')).toBe(1_500_000)
  })

  it('reads the k/m shorthand people use at a counter', () => {
    expect(parseLira('200k')).toBe(200_000)
    expect(parseLira('600K')).toBe(600_000)
    expect(parseLira('1.5m')).toBe(1_500_000)
    expect(parseLira('0.5k')).toBe(500)
  })

  it('treats empty input as zero', () => {
    expect(parseLira('')).toBe(0)
    expect(parseLira('   ')).toBe(0)
  })

  it('rejects anything it cannot read', () => {
    expect(parseLira('abc')).toBeNull()
    expect(parseLira('-5000')).toBeNull()
    expect(parseLira('12kk')).toBeNull()
    expect(parseLira('1.2.3')).toBeNull()
  })
})

describe('parseUsdCents', () => {
  it('reads whole dollars', () => {
    expect(parseUsdCents('97')).toBe(9_700)
    expect(parseUsdCents('$100')).toBe(10_000)
  })

  it('reads cents exactly, without float drift', () => {
    expect(parseUsdCents('97.78')).toBe(9_778)
    expect(parseUsdCents('0.07')).toBe(7)
    expect(parseUsdCents('1.10')).toBe(110)
  })

  it('pads a single decimal place', () => {
    expect(parseUsdCents('97.7')).toBe(9_770)
  })

  it('handles a leading decimal point', () => {
    expect(parseUsdCents('.5')).toBe(50)
  })

  it('treats empty input as zero', () => {
    expect(parseUsdCents('')).toBe(0)
  })

  it('rejects more than two decimal places and junk', () => {
    expect(parseUsdCents('1.234')).toBeNull()
    expect(parseUsdCents('abc')).toBeNull()
    expect(parseUsdCents('-1')).toBeNull()
  })
})

describe('conversion', () => {
  it('converts cents to lira at the given rate', () => {
    expect(usdCentsToLira(10_000, 90_000)).toBe(9_000_000)
    expect(usdCentsToLira(222, 90_000)).toBe(199_800)
  })

  it('converts whole dollars exactly', () => {
    expect(usdToLira(97, 90_000)).toBe(8_730_000)
  })

  it('stays integral on a rate that is not a multiple of 100', () => {
    const lira = usdCentsToLira(1, 89_750)
    expect(Number.isInteger(lira)).toBe(true)
    expect(lira).toBe(898)
  })
})

describe('formatting', () => {
  it('groups lira', () => {
    expect(formatLira(8_800_000)).toBe('8,800,000')
  })

  it('shows dollars to the cent', () => {
    expect(formatUsd(97.777)).toBe('$97.78')
    expect(formatUsd(-12.5)).toBe('-$12.50')
  })

  it('abbreviates note labels', () => {
    expect(formatLiraNote(100_000)).toBe('100k')
    expect(formatLiraNote(5_000)).toBe('5k')
  })
})

describe('groupAmountInput', () => {
  it('groups thousands as the amount is typed', () => {
    expect(groupAmountInput('200000')).toBe('200,000')
    expect(groupAmountInput('1500000')).toBe('1,500,000')
    expect(groupAmountInput('9000')).toBe('9,000')
  })

  it('leaves short numbers alone', () => {
    expect(groupAmountInput('')).toBe('')
    expect(groupAmountInput('2')).toBe('2')
    expect(groupAmountInput('999')).toBe('999')
  })

  it('regroups instead of stacking separators', () => {
    expect(groupAmountInput('200,000')).toBe('200,000')
    expect(groupAmountInput('20,0000')).toBe('200,000')
  })

  it('groups only the whole part of a decimal', () => {
    expect(groupAmountInput('1234.56')).toBe('1,234.56')
    expect(groupAmountInput('1234.')).toBe('1,234.')
  })

  it('leaves the k/m shorthand as typed', () => {
    expect(groupAmountInput('200k')).toBe('200k')
    expect(groupAmountInput('1.5m')).toBe('1.5m')
  })

  it('does not fight the user over input it cannot read', () => {
    expect(groupAmountInput('abc')).toBe('abc')
    expect(groupAmountInput('12-34')).toBe('12-34')
  })

  it('stays stable when applied twice', () => {
    for (const input of ['200000', '1234.56', '200k', '', 'abc', '20,0000']) {
      expect(groupAmountInput(groupAmountInput(input))).toBe(groupAmountInput(input))
    }
  })

  it('never changes what the amount parses to', () => {
    for (let value = 0; value < 2_000_000; value += 4_637) {
      expect(parseLira(groupAmountInput(String(value)))).toBe(value)
    }
  })
})

describe('sanitizeRate', () => {
  it('keeps a sane rate', () => {
    expect(sanitizeRate(89_500)).toBe(89_500)
  })

  it('falls back on nonsense', () => {
    expect(sanitizeRate(0)).toBe(DEFAULT_RATE)
    expect(sanitizeRate(-1)).toBe(DEFAULT_RATE)
    expect(sanitizeRate('banana')).toBe(DEFAULT_RATE)
    expect(sanitizeRate(null)).toBe(DEFAULT_RATE)
    expect(sanitizeRate(999_999_999)).toBe(DEFAULT_RATE)
  })
})
