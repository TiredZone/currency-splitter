import { useLayoutEffect, useRef, type ChangeEvent } from 'react'
import { groupAmountInput } from '../core/money.ts'

/**
 * Reformats an amount field to "200,000" as it's typed, without the caret
 * jumping to the end on every keystroke.
 *
 * Two things make separator-grouped inputs feel broken, and both are handled
 * here: the caret is re-anchored by counting significant characters rather than
 * raw offsets, and backspacing onto a separator deletes the digit behind it
 * instead of removing a comma that immediately reappears.
 */
export function useGroupedAmount(value: string, onChange: (next: string) => void) {
  const inputRef = useRef<HTMLInputElement>(null)
  const caretRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const caret = caretRef.current
    caretRef.current = null
    if (caret === null) return
    inputRef.current?.setSelectionRange(caret, caret)
  })

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    let next = event.target.value
    let caret = event.target.selectionStart ?? next.length

    // Backspace landed on a separator: take the digit in front of it too.
    if (value.length - next.length === 1 && value[caret] === ',' && caret > 0) {
      next = next.slice(0, caret - 1) + next.slice(caret)
      caret -= 1
    }

    const significant = next.slice(0, caret).replace(/,/g, '').length
    const formatted = groupAmountInput(next)

    caretRef.current = caretAfter(formatted, significant)
    onChange(formatted)
  }

  return { inputRef, handleChange }
}

/** Index just past the nth character that isn't a separator. */
function caretAfter(formatted: string, significant: number): number {
  if (significant <= 0) return 0

  let seen = 0
  for (let i = 0; i < formatted.length; i += 1) {
    if (formatted[i] === ',') continue
    seen += 1
    if (seen === significant) return i + 1
  }

  return formatted.length
}
