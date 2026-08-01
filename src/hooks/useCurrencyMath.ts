import { useMemo } from 'react'
import type { Drawer } from '../core/denominations.ts'
import { parseLira, parseUsdCents, usdCentsToLira, type Currency } from '../core/money.ts'
import {
  bestSplit,
  classifyChange,
  createSplitContext,
  evaluateSplit,
  overshootFor,
  type ChangeStatus,
  type Overshoot,
  type Split,
  type SplitContext,
} from '../core/solver.ts'

export interface TransactionInput {
  readonly billText: string
  readonly billCurrency: Currency
  readonly paidUsdText: string
  readonly paidLbpText: string
  readonly rate: number
  readonly drawer: Drawer
}

export interface TransactionMath {
  readonly billLira: number | null
  readonly paidLira: number | null
  readonly billValid: boolean
  readonly paidUsdValid: boolean
  readonly paidLbpValid: boolean
  readonly hasInput: boolean
  readonly status: ChangeStatus | null
  readonly context: SplitContext | null
  readonly recommended: Split | null
}

/** Parse the raw fields and set up the solver. Pure derivation, no state. */
export function useTransactionMath(input: TransactionInput): TransactionMath {
  const { billText, billCurrency, paidUsdText, paidLbpText, rate, drawer } = input

  return useMemo(() => {
    const billRaw = billCurrency === 'LBP' ? parseLira(billText) : parseUsdCents(billText)
    const paidUsdCents = parseUsdCents(paidUsdText)
    const paidLbp = parseLira(paidLbpText)

    const billValid = billRaw !== null
    const paidUsdValid = paidUsdCents !== null
    const paidLbpValid = paidLbp !== null

    const billLira =
      billRaw === null ? null : billCurrency === 'LBP' ? billRaw : usdCentsToLira(billRaw, rate)
    const paidLira =
      paidUsdCents === null || paidLbp === null
        ? null
        : usdCentsToLira(paidUsdCents, rate) + paidLbp

    const hasInput =
      billText.trim() !== '' && (paidUsdText.trim() !== '' || paidLbpText.trim() !== '')

    if (billLira === null || paidLira === null || !hasInput) {
      return {
        billLira,
        paidLira,
        billValid,
        paidUsdValid,
        paidLbpValid,
        hasInput,
        status: null,
        context: null,
        recommended: null,
      }
    }

    const status = classifyChange(paidLira - billLira)
    if (status.kind !== 'change') {
      return {
        billLira,
        paidLira,
        billValid,
        paidUsdValid,
        paidLbpValid,
        hasInput,
        status,
        context: null,
        recommended: null,
      }
    }

    const context = createSplitContext(status.changeLira, rate, drawer)
    return {
      billLira,
      paidLira,
      billValid,
      paidUsdValid,
      paidLbpValid,
      hasInput,
      status,
      context,
      recommended: bestSplit(context),
    }
  }, [billText, billCurrency, paidUsdText, paidLbpText, rate, drawer])
}

/**
 * The split currently on screen. `override` is the USD amount the user has
 * dialled in; null means follow the recommendation.
 */
export function useActiveSplit(
  context: SplitContext | null,
  recommended: Split | null,
  override: number | null,
): { split: Split | null; overshoot: Overshoot | null } {
  return useMemo(() => {
    if (context === null || recommended === null) return { split: null, overshoot: null }
    const split = override === null ? recommended : evaluateSplit(context, override)
    return { split, overshoot: overshootFor(context, split) }
  }, [context, recommended, override])
}
