import { describe, expect, it } from 'vitest'
import { preiseAnpassen, totale, zeilenTotal } from './berechnung'
import { formatCHF, formatDatum, formatMenge, ibanGueltig, parseZahl, plusTage } from './format'
import { flach, gruppieren, raumNameFehler, verschieben } from './raeume'
import type { Leistung, Position } from './typen'

const p = (menge: number | null, preis: number | null, typ: Position['typ'] = 'normal') => ({ menge, preis, typ })

describe('Berechnung', () => {
  it('rechnet Zeilen rappengenau', () => {
    expect(zeilenTotal(p(25, 3.8))).toBe(95)
    expect(zeilenTotal(p(1.5, 0.33))).toBe(0.5) // 0.495 → kaufmännisch gerundet
    expect(zeilenTotal(p(1.1, 1.05))).toBe(1.16) // 1.155, als Fliesskommazahl knapp darunter
    expect(zeilenTotal(p(-1.5, 0.33))).toBe(-0.5)
    expect(zeilenTotal(p(null, 10))).toBe(0)
  })
  it('behandelt pauschal und nach Aufwand', () => {
    expect(zeilenTotal(p(null, 2500, 'pauschal'))).toBe(2500)
    expect(zeilenTotal(p(5, 70, 'nach_aufwand'))).toBe(0)
  })
  it('rundet die MwSt je nach Einstellung', () => {
    const pos = [p(1, 1234.5, 'normal')]
    expect(totale(pos, 8.1, true)).toEqual({ netto: 1234.5, mwst: 100, total: 1334.5 })
    expect(totale(pos, 8.1, false)).toEqual({ netto: 1234.5, mwst: 99.99, total: 1334.49 })
    expect(totale([], 8.1, true)).toEqual({ netto: 0, mwst: 0, total: 0 })
  })
  it('passt nur Katalogpreise an', () => {
    const l = { id: 'l1', preis_privat: 1, preis_firma: 2, preis_verwaltung: 3 } as Leistung
    const basis = { beschreibung: '', menge: 1, einheit: '' as const, preis: 9, typ: 'normal' as const }
    const r = preiseAnpassen(
      [{ id: 'r', name: 'R', positionen: [{ ...basis, id: 'a', leistung_id: 'l1' }, { ...basis, id: 'b', leistung_id: null }] }],
      [l], 'Verwaltung',
    )
    expect(r[0]!.positionen.map((x) => x.preis)).toEqual([3, 9])
  })
})

describe('Format', () => {
  it('CHF und Mengen', () => {
    expect(formatCHF(1234.5)).toBe("1'234.50")
    expect(formatCHF(-1234567.891)).toBe("-1'234'567.89")
    expect(formatCHF(-0.001)).toBe('0.00')
    expect(formatMenge(12.5)).toBe('12.5')
    expect(formatMenge(100)).toBe('100')
    expect(formatMenge(1200.25)).toBe("1'200.25")
    expect(formatMenge(0)).toBe('0')
  })
  it('liest Zahlen', () => {
    expect(parseZahl("1'234.50")).toBe(1234.5)
    expect(parseZahl('12,5')).toBe(12.5)
    expect(parseZahl('1.234,50')).toBe(1234.5)
    expect(parseZahl('1,234.50')).toBe(1234.5)
    expect(parseZahl('3.')).toBe(3)
    expect(parseZahl('')).toBeNull()
    expect(parseZahl('abc')).toBeUndefined()
    expect(parseZahl('-')).toBeUndefined()
    expect(parseZahl('9999999999')).toBeUndefined()
  })
  it('IBAN', () => {
    expect(ibanGueltig('CH93 0076 2011 6238 5295 7')).toBe(true)
    expect(ibanGueltig('CH94 0076 2011 6238 5295 7')).toBe(false)
    expect(ibanGueltig('DE89 3704 0044 0532 0130 00')).toBe(false)
  })
  it('Datum', () => {
    expect(formatDatum('2026-03-01')).toBe('01.03.2026')
    expect(plusTage('2026-12-21', 30)).toBe('2027-01-20')
    expect(plusTage('2026-03-28', 2)).toBe('2026-03-30') // über die Zeitumstellung
  })
})

describe('Räume', () => {
  it('gruppiert, behält leere Räume und Reihenfolge', () => {
    const r = gruppieren(['Küche', 'Bad'], [{ raum: 'Bad', x: 1 }, { raum: 'Neu', x: 2 }], (z) => ({ x: z.x }))
    expect(r.map((a) => [a.name, a.positionen.length])).toEqual([['Küche', 0], ['Bad', 1], ['Neu', 1]])
    expect(flach(r)).toEqual([{ x: 1, raum: 'Bad' }, { x: 2, raum: 'Neu' }])
    expect(raumNameFehler(r, ' küche ')).toBeTruthy()
    expect(raumNameFehler(r, 'Küche', r[0]!.id)).toBeNull()
  })
  it('verschiebt', () => {
    const l = ['a', 'b', 'c'].map((id) => ({ id }))
    expect(verschieben(l, 'a', 'c').map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(verschieben(l, 'x', 'c')).toBe(l)
  })
})
