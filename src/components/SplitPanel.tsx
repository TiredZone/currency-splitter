import { formatLiraWithUnit, formatUsd, formatWholeUsd, liraToUsd } from '../core/money.ts'
import type { Overshoot, Split, SplitContext } from '../core/solver.ts'
import { NoteList } from './NoteList.tsx'

interface SplitPanelProps {
  readonly context: SplitContext
  readonly split: Split
  readonly overshoot: Overshoot | null
  readonly overridden: boolean
  readonly onStep: (delta: number) => void
  readonly onReset: () => void
}

/**
 * The payout. One control — how much goes back in dollars — and the lira side
 * follows. The stepper only ever lands on amounts the drawer can actually build.
 */
export function SplitPanel({
  context,
  split,
  overshoot,
  overridden,
  onStep,
  onReset,
}: SplitPanelProps) {
  const atFloor = split.usdGiven === 0
  const atCeiling = split.usdGiven === context.maxUsd

  return (
    <section className="split">
      <div className="split__side">
        <header className="split__head">
          <h2 className="split__title">Give in USD</h2>
          <p className="split__amount">{formatWholeUsd(split.usdGiven)}</p>
        </header>

        <div className="stepper" role="group" aria-label="Dollars to hand over">
          <button type="button" className="stepper__btn" onClick={() => onStep(-5)} disabled={atFloor}>
            &minus;5
          </button>
          <button type="button" className="stepper__btn" onClick={() => onStep(-1)} disabled={atFloor}>
            &minus;1
          </button>
          <output className="stepper__value">{formatWholeUsd(split.usdGiven)}</output>
          <button
            type="button"
            className="stepper__btn"
            onClick={() => onStep(1)}
            disabled={atCeiling}
          >
            +1
          </button>
          <button
            type="button"
            className="stepper__btn"
            onClick={() => onStep(5)}
            disabled={atCeiling}
          >
            +5
          </button>
        </div>

        <NoteList tallies={split.usdNotes} currency="usd" empty="no dollars" />
      </div>

      <div className="split__side">
        <header className="split__head">
          <h2 className="split__title">Then in LBP</h2>
          <p className="split__amount">{formatLiraWithUnit(split.lbpGiven)}</p>
        </header>
        <NoteList tallies={split.lbpNotes} currency="lbp" empty="no lira" />
      </div>

      <KeptLine split={split} rate={context.rate} />

      {overshoot !== null && (
        <div className="alt">
          <p className="alt__title">Or hand over a bit more</p>
          <p className="alt__body">
            {formatWholeUsd(overshoot.usdGiven)} + {formatLiraWithUnit(overshoot.lbpGiven)} &mdash;
            that&rsquo;s {formatLiraWithUnit(overshoot.overpay)} over, but nothing is left hanging.
          </p>
          <NoteList tallies={overshoot.lbpNotes} currency="lbp" />
        </div>
      )}

      {overridden && (
        <button type="button" className="split__best" onClick={onReset}>
          back to best split
        </button>
      )}
    </section>
  )
}

function KeptLine({ split, rate }: { readonly split: Split; readonly rate: number }) {
  if (split.kept === 0) {
    return <p className="kept kept--clean">Settles exactly &mdash; nothing left over.</p>
  }

  if (split.shortOnNotes) {
    return (
      <p className="kept kept--warn">
        You&rsquo;d keep {formatLiraWithUnit(split.kept)} ({formatUsd(liraToUsd(split.kept, rate))})
        &mdash; the drawer can&rsquo;t make the rest. Switch a note back on, or see below.
      </p>
    )
  }

  return (
    <p className="kept">
      Rounded down &mdash; you keep {formatLiraWithUnit(split.kept)}.
    </p>
  )
}
