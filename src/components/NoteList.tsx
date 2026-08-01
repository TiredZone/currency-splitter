import { formatLiraNote, formatWholeUsd } from '../core/money.ts'
import type { NoteTally } from '../core/notes.ts'

interface NoteListProps {
  readonly tallies: readonly NoteTally[]
  readonly currency: 'usd' | 'lbp'
  readonly empty?: string
}

/** The physical notes to pull, largest first. */
export function NoteList({ tallies, currency, empty = 'nothing' }: NoteListProps) {
  if (tallies.length === 0) {
    return <p className="note-list note-list--empty">{empty}</p>
  }

  return (
    <ul className={`note-list note-list--${currency}`}>
      {tallies.map(({ note, count }) => (
        <li key={note} className="note-list__item">
          <span className="note-list__note">
            {currency === 'usd' ? formatWholeUsd(note) : formatLiraNote(note)}
          </span>
          <span className="note-list__count">&times;{count}</span>
        </li>
      ))}
    </ul>
  )
}
