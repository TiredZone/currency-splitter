import { useCallback, useState } from 'react'
import { AmountField } from './components/AmountField.tsx'
import { ChangeHeadline } from './components/ChangeHeadline.tsx'
import { DrawerPanel } from './components/DrawerPanel.tsx'
import { SplitPanel } from './components/SplitPanel.tsx'
import { FULL_DRAWER, sanitizeDrawer, toggleNote } from './core/denominations.ts'
import { DEFAULT_RATE, sanitizeRate, type Currency } from './core/money.ts'
import { stepUsd } from './core/solver.ts'
import { RateBar } from './components/RateBar.tsx'
import { useActiveSplit, useTransactionMath } from './hooks/useCurrencyMath.ts'
import { usePersistentState } from './hooks/usePersistentState.ts'

/**
 * The USD override is tagged with the change amount it was chosen for, so that
 * changing the bill or the payment silently drops a stale override instead of
 * carrying "$80" over to a customer it was never meant for.
 */
interface UsdOverride {
  readonly usd: number
  readonly forChange: number
}

export default function App() {
  const [rate, setRate] = usePersistentState('cs.rate', DEFAULT_RATE, sanitizeRate)
  const [drawer, setDrawer] = usePersistentState('cs.drawer', FULL_DRAWER, sanitizeDrawer)

  const [billText, setBillText] = useState('')
  const [billCurrency, setBillCurrency] = useState<Currency>('LBP')
  const [paidUsdText, setPaidUsdText] = useState('')
  const [paidLbpText, setPaidLbpText] = useState('')
  const [override, setOverride] = useState<UsdOverride | null>(null)

  const math = useTransactionMath({
    billText,
    billCurrency,
    paidUsdText,
    paidLbpText,
    rate,
    drawer,
  })

  const changeLira = math.status?.kind === 'change' ? math.status.changeLira : null
  const activeOverride =
    override !== null && changeLira !== null && override.forChange === changeLira
      ? override.usd
      : null

  const { split, overshoot } = useActiveSplit(math.context, math.recommended, activeOverride)

  const handleStep = useCallback(
    (delta: number) => {
      if (math.context === null || split === null || changeLira === null) return
      setOverride({ usd: stepUsd(math.context, split.usdGiven, delta), forChange: changeLira })
    },
    [math.context, split, changeLira],
  )

  const clear = useCallback(() => {
    setBillText('')
    setPaidUsdText('')
    setPaidLbpText('')
    setOverride(null)
  }, [])

  return (
    <div className="app">
      <RateBar rate={rate} onChange={setRate} />

      <main className="app__main">
        <section className="inputs">
          <div className="inputs__bill">
            <AmountField
              label="Bill"
              value={billText}
              onChange={setBillText}
              placeholder={billCurrency === 'LBP' ? '200,000' : '2.22'}
              invalid={!math.billValid}
              autoFocus
            />
            <div className="toggle" role="group" aria-label="Bill currency">
              {(['LBP', 'USD'] as const).map((currency) => (
                <button
                  key={currency}
                  type="button"
                  className={`toggle__btn${billCurrency === currency ? ' toggle__btn--on' : ''}`}
                  onClick={() => setBillCurrency(currency)}
                  aria-pressed={billCurrency === currency}
                >
                  {currency}
                </button>
              ))}
            </div>
          </div>

          <p className="inputs__legend">Customer paid</p>
          <div className="inputs__paid">
            <AmountField
              label="in USD"
              value={paidUsdText}
              onChange={setPaidUsdText}
              placeholder="100"
              suffix="$"
              invalid={!math.paidUsdValid}
            />
            <AmountField
              label="in LBP"
              value={paidLbpText}
              onChange={setPaidLbpText}
              placeholder="0"
              suffix="L"
              invalid={!math.paidLbpValid}
            />
          </div>
        </section>

        <ChangeHeadline status={math.status} rate={rate} />

        {math.context !== null && split !== null && (
          <SplitPanel
            context={math.context}
            split={split}
            overshoot={overshoot}
            overridden={activeOverride !== null}
            onStep={handleStep}
            onReset={() => setOverride(null)}
          />
        )}

        <DrawerPanel
          drawer={drawer}
          onToggle={(currency, note) => setDrawer(toggleNote(drawer, currency, note))}
          onReset={() => setDrawer(FULL_DRAWER)}
        />

        <button type="button" className="clear" onClick={clear}>
          Clear
        </button>
      </main>
    </div>
  )
}
