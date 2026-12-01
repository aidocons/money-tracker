import { pressKey, type AmountKey } from '../../domain/amountInput'
import Icon from '../../ui/Icon'

const KEYS: AmountKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']

export default function Keypad({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 'auto' }}>
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === 'back' ? 'Delete' : k}
          onClick={() => onChange(pressKey(value, k))}
          style={{
            height: 52, border: 0, borderRadius: 14, background: 'transparent', font: '600 24px Inter, sans-serif',
            color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {k === 'back' ? <Icon name="backspace" size={26} /> : k}
        </button>
      ))}
    </div>
  )
}
