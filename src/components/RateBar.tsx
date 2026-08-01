import { useEffect, useState } from 'react'
import { DEFAULT_RATE, formatLira, parseLira } from '../core/money.ts'
import { useGroupedAmount } from '../hooks/useGroupedAmount.ts'

interface RateBarProps {
  readonly rate: number
  readonly onChange: (rate: number) => void
}

/**
 * The rate lives at the top because it silently governs every number below it.
 * Editing is behind a tap so it can't be nudged mid-transaction, but it's always
 * visible so a stale rate can't go unnoticed.
 */
export function RateBar({ rate, onChange }: RateBarProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => formatLira(rate))
  const { inputRef, handleChange } = useGroupedAmount(draft, setDraft)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing, inputRef])

  const open = () => {
    setDraft(formatLira(rate))
    setEditing(true)
  }

  const commit = () => {
    const parsed = parseLira(draft)
    if (parsed !== null && parsed > 0) onChange(parsed)
    setEditing(false)
  }

  const cancel = () => {
    setDraft(formatLira(rate))
    setEditing(false)
  }

  if (!editing) {
    return (
      <button type="button" className="rate-bar" onClick={open}>
        <span className="rate-bar__label">rate</span>
        <span className="rate-bar__value">{formatLira(rate)}</span>
        <span className="rate-bar__unit">L / $1</span>
        <span className="rate-bar__edit" aria-hidden="true">
          edit
        </span>
      </button>
    )
  }

  return (
    <div className="rate-bar rate-bar--editing">
      <span className="rate-bar__label">rate</span>
      <input
        ref={inputRef}
        className="rate-bar__input"
        value={draft}
        onChange={handleChange}
        size={1}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
          if (event.key === 'Escape') cancel()
        }}
        onBlur={commit}
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        aria-label="Exchange rate, lira per dollar"
      />
      <span className="rate-bar__unit">L / $1</span>
      <button
        type="button"
        className="rate-bar__reset"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          onChange(DEFAULT_RATE)
          setEditing(false)
        }}
      >
        {formatLira(DEFAULT_RATE)}
      </button>
    </div>
  )
}
