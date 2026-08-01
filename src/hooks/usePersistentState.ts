import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * State backed by localStorage, for the two things that should survive a reload:
 * the rate and the drawer. Everything about the current customer is deliberately
 * not persisted.
 *
 * `sanitize` runs on whatever comes back out of storage, so a stale or
 * hand-edited payload can never put the app into a state the solver can't handle.
 */
export function usePersistentState<T>(
  key: string,
  fallback: T,
  sanitize: (value: unknown) => T,
): [T, (next: T) => void] {
  const sanitizeRef = useRef(sanitize)
  sanitizeRef.current = sanitize

  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return fallback
    try {
      const stored = window.localStorage.getItem(key)
      if (stored === null) return fallback
      return sanitizeRef.current(JSON.parse(stored) as unknown)
    } catch {
      return fallback
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Private browsing or a full quota. Not worth interrupting a sale over.
    }
  }, [key, value])

  const update = useCallback((next: T) => {
    setValue(sanitizeRef.current(next))
  }, [])

  return [value, update]
}
