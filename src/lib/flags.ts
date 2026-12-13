/** Regional-indicator flag emoji ("🇹🇭") → ISO country code ("TH"). */
export function codeFromFlagEmoji(flag: string | undefined): string | null {
  if (!flag) return null
  const points = [...flag].map((c) => c.codePointAt(0) ?? 0).filter((p) => p >= 0x1f1e6 && p <= 0x1f1ff)
  if (points.length !== 2) return null
  return String.fromCharCode(...points.map((p) => p - 0x1f1e6 + 65))
}

/** ISO country code ("TH") → flag emoji ("🇹🇭"). */
export function flagEmojiFromCode(code: string): string {
  return /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...code.toUpperCase().split('').map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
    : '🌍'
}

/** Best country code for a destination: explicit code first, then the flag emoji. */
export function countryCodeOf(d: { countryCode?: string; flag?: string }): string | null {
  const explicit = d.countryCode?.trim().toUpperCase()
  if (explicit && /^[A-Z]{2}$/.test(explicit)) return explicit
  return codeFromFlagEmoji(d.flag)
}

const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK']

/** Local currency suggestion for a country (only currencies the app knows about). */
export const COUNTRY_CURRENCY: Record<string, string> = {
  IL: 'ILS', US: 'USD', TH: 'THB', VN: 'VND', NP: 'NPR', IN: 'INR', LA: 'LAK', KH: 'USD', ID: 'IDR', MY: 'MYR',
  LK: 'LKR', PH: 'PHP', JP: 'JPY', GB: 'GBP', ...Object.fromEntries(EURO.map((c) => [c, 'EUR'])),
}
