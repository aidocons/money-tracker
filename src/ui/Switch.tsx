export default function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={{
        width: 51,
        height: 31,
        borderRadius: 16,
        border: 0,
        padding: 2,
        background: checked ? 'var(--accent)' : 'var(--line)',
        cursor: 'pointer',
        display: 'flex',
        justifyContent: checked ? 'flex-end' : 'flex-start',
      }}
    >
      <span
        style={{
          width: 27,
          height: 27,
          borderRadius: 14,
          background: '#FFFFFF',
          boxShadow: '0 1px 3px rgba(17,24,39,.2)',
        }}
      />
    </button>
  )
}
