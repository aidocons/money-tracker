export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back'

const MAX_DIGITS = 6
const MAX_DECIMALS = 3

/** Apply one keypad press to the amount string. */
export function pressKey(current: string, key: AmountKey): string {
  if (key === 'back') return current.length > 1 ? current.slice(0, -1) : '0'
  if (key === '.') return current.includes('.') ? current : current + '.'
  if (current === '0') return key
  const dot = current.indexOf('.')
  if (dot >= 0 && current.length - dot - 1 >= MAX_DECIMALS) return current
  if (current.replace('.', '').length >= MAX_DIGITS) return current
  return current + key
}
