import { useId } from 'react'
import { useGroupedAmount } from '../hooks/useGroupedAmount.ts'

interface AmountFieldProps {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly placeholder?: string
  readonly suffix?: string
  readonly invalid?: boolean
  readonly autoFocus?: boolean
}

/**
 * A numeric field that groups thousands as you type.
 *
 * `inputMode="decimal"` rather than `type="number"` so phones open a number pad
 * without the spinner, the scroll-wheel hazard, or the silent value loss
 * `type="number"` inflicts on partially typed input — and so the grouping
 * separators are allowed to exist at all.
 *
 * `size={1}` matters: an input's default intrinsic width is 20 characters, and
 * two of those side by side burst the card on a narrow phone.
 */
export function AmountField({
  label,
  value,
  onChange,
  placeholder,
  suffix,
  invalid = false,
  autoFocus = false,
}: AmountFieldProps) {
  const id = useId()
  const { inputRef, handleChange } = useGroupedAmount(value, onChange)

  return (
    <div className={`field${invalid ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="field__control">
        <input
          id={id}
          ref={inputRef}
          className="field__input"
          value={value}
          onChange={handleChange}
          inputMode="decimal"
          size={1}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder={placeholder ?? '0'}
          aria-invalid={invalid}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of a single-purpose tool
          autoFocus={autoFocus}
        />
        {suffix !== undefined && <span className="field__suffix">{suffix}</span>}
      </div>
    </div>
  )
}
