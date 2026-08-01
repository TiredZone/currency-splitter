import { LBP_NOTES, USD_NOTES, type Drawer } from '../core/denominations.ts'
import { formatLiraNote, formatWholeUsd } from '../core/money.ts'

interface DrawerPanelProps {
  readonly drawer: Drawer
  readonly onToggle: (currency: 'usd' | 'lbp', note: number) => void
  readonly onReset: () => void
}

/**
 * Tap a note to mark it as out of stock. One tap, no counts to keep straight —
 * bookkeeping that drifts is worse than no bookkeeping at all.
 */
export function DrawerPanel({ drawer, onToggle, onReset }: DrawerPanelProps) {
  const missing = USD_NOTES.length - drawer.usd.length + (LBP_NOTES.length - drawer.lbp.length)

  return (
    <section className="drawer">
      <header className="drawer__header">
        <h2 className="drawer__title">Drawer</h2>
        <p className="drawer__hint">
          {missing === 0 ? 'tap a note you’ve run out of' : `${missing} switched off`}
        </p>
        {missing > 0 && (
          <button type="button" className="drawer__reset" onClick={onReset}>
            all back
          </button>
        )}
      </header>

      <div className="drawer__row">
        {USD_NOTES.map((note) => (
          <NoteChip
            key={`usd-${note}`}
            label={formatWholeUsd(note)}
            available={drawer.usd.includes(note)}
            onClick={() => onToggle('usd', note)}
          />
        ))}
      </div>

      <div className="drawer__row">
        {LBP_NOTES.map((note) => (
          <NoteChip
            key={`lbp-${note}`}
            label={formatLiraNote(note)}
            available={drawer.lbp.includes(note)}
            onClick={() => onToggle('lbp', note)}
          />
        ))}
      </div>
    </section>
  )
}

interface NoteChipProps {
  readonly label: string
  readonly available: boolean
  readonly onClick: () => void
}

function NoteChip({ label, available, onClick }: NoteChipProps) {
  return (
    <button
      type="button"
      className={`chip${available ? '' : ' chip--off'}`}
      onClick={onClick}
      aria-pressed={available}
      aria-label={`${label} ${available ? 'available' : 'out of stock'}`}
    >
      {label}
    </button>
  )
}
