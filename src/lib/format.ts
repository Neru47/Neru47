function mitTausender(ganz: string) {
  return ganz.replace(/\B(?=(\d{3})+$)/g, "'")
}

/** 1234.5 → 1'234.50 */
export function formatCHF(betrag: number): string {
  const text = Math.abs(betrag).toFixed(2)
  const minus = betrag < 0 && Number(text) !== 0 ? '-' : ''
  return minus + mitTausender(text.slice(0, -3)) + text.slice(-3)
}

/** 12.50 → 12.5, 1200 → 1'200 */
export function formatMenge(menge: number): string {
  return formatCHF(menge).replace(/\.?0+$/, '')
}

/** Liest Schweizer und deutsche Schreibweisen. undefined = ungültig, null = leer. */
export function parseZahl(eingabe: string): number | null | undefined {
  let t = eingabe.replace(/[\s'’]/g, '').replace('−', '-')
  if (t === '') return null
  if (t.includes(',')) {
    // Steht das Komma nach dem Punkt, ist der Punkt ein Tausendertrennzeichen
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return undefined
  const n = Number(Number(t).toFixed(2))
  return Math.abs(n) < 1e9 ? n + 0 : undefined
}

/** 2026-03-01 → 01.03.2026 */
export function formatDatum(iso: string): string {
  const [j, m, t] = iso.slice(0, 10).split('-')
  return `${t}.${m}.${j}`
}

export function heute(): string {
  // Das schwedische Format entspricht ISO (JJJJ-MM-TT)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(new Date())
}

export function plusTage(iso: string, tage: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + tage)
  return d.toISOString().slice(0, 10)
}

/** Prüft eine Schweizer oder Liechtensteiner IBAN samt Prüfziffer. */
export function ibanGueltig(eingabe: string): boolean {
  const iban = eingabe.replace(/\s/g, '').toUpperCase()
  if (!/^(CH|LI)\d{7}[0-9A-Z]{12}$/.test(iban)) return false
  const ziffern = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (b) => String(b.charCodeAt(0) - 55))
  return BigInt(ziffern) % 97n === 1n
}
