/**
 * Safe arithmetic evaluator for the keypad (+ - × ÷). No eval().
 * Returns null when the expression is incomplete or invalid.
 */
export function evaluateExpression(input: string): number | null {
  const expr = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '').replace(/\s+/g, '')
  if (!expr) return null
  const tokens = expr.match(/\d*\.?\d+|\d+\.|[+\-*/]/g)
  if (!tokens || tokens.join('') !== expr) return null

  const values: number[] = []
  const ops: string[] = []
  const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }
  const apply = () => {
    const op = ops.pop()
    const b = values.pop()
    const a = values.pop()
    if (op === undefined || a === undefined || b === undefined) return false
    values.push(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b === 0 ? NaN : a / b)
    return true
  }

  let expectNumber = true
  for (const t of tokens) {
    if (/[+\-*/]/.test(t)) {
      if (expectNumber) return null
      while (ops.length && prec[ops[ops.length - 1]] >= prec[t]) if (!apply()) return null
      ops.push(t)
      expectNumber = true
    } else {
      if (!expectNumber) return null
      values.push(parseFloat(t))
      expectNumber = false
    }
  }
  if (expectNumber) return null
  while (ops.length) if (!apply()) return null
  const result = values[0]
  return values.length === 1 && Number.isFinite(result) ? result : null
}

export const hasOperator = (input: string) => /[+\-×÷*/−]/.test(input.replace(/^-/, ''))

/** "1250000+3500.5" → "1,250,000+3,500.5": thousands separators for display only (the expression itself stays plain). */
export const groupDigits = (input: string) =>
  input.replace(/\d+/g, (run, at: number, all: string) => (all[at - 1] === '.' ? run : run.replace(/\B(?=(\d{3})+(?!\d))/g, ',')))
