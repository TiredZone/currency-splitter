import { formatLiraWithUnit, formatUsd, liraToUsd } from '../core/money.ts'
import type { ChangeStatus } from '../core/solver.ts'

interface ChangeHeadlineProps {
  readonly status: ChangeStatus | null
  readonly rate: number
}

/** The one number the whole screen exists to produce. */
export function ChangeHeadline({ status, rate }: ChangeHeadlineProps) {
  if (status === null) {
    return (
      <section className="headline headline--idle">
        <p className="headline__label">Change due</p>
        <p className="headline__primary">&mdash;</p>
        <p className="headline__secondary">enter the bill and what they handed you</p>
      </section>
    )
  }

  if (status.kind === 'exact') {
    return (
      <section className="headline headline--exact">
        <p className="headline__label">Exact payment</p>
        <p className="headline__primary">No change</p>
        <p className="headline__secondary">nothing to hand back</p>
      </section>
    )
  }

  if (status.kind === 'owed') {
    return (
      <section className="headline headline--owed">
        <p className="headline__label">Still owed by customer</p>
        <p className="headline__primary">{formatLiraWithUnit(status.shortfallLira)}</p>
        <p className="headline__secondary">
          {formatUsd(liraToUsd(status.shortfallLira, rate))} short
        </p>
      </section>
    )
  }

  return (
    <section className="headline">
      <p className="headline__label">Change due</p>
      <p className="headline__primary">{formatUsd(liraToUsd(status.changeLira, rate))}</p>
      <p className="headline__secondary">{formatLiraWithUnit(status.changeLira)}</p>
    </section>
  )
}
