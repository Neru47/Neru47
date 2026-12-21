import type { Kundentyp, Leistung, Position, Raum } from './typen'

// Gerechnet wird in ganzen Rappen bzw. Hundertsteln, damit keine Fliesskommafehler
// entstehen. Die SQL-Funktionen zeilen_total und mwst_betrag folgen denselben Regeln.

const hundertstel = (n: number) => Math.round(n * 100)
const kaufmaennisch = (n: number) => Math.sign(n) * Math.round(Math.abs(n))

type Rechenposition = Pick<Position, 'typ' | 'menge' | 'preis'>

function zeilenRappen(p: Rechenposition): number {
  if (p.typ === 'nach_aufwand') return 0
  const preis = hundertstel(p.preis ?? 0)
  return p.typ === 'pauschal' ? preis : kaufmaennisch((hundertstel(p.menge ?? 0) * preis) / 100)
}

/** Total einer Zeile in CHF */
export function zeilenTotal(p: Rechenposition): number {
  return zeilenRappen(p) / 100
}

export function summe(positionen: Rechenposition[]): number {
  return positionen.reduce((s, p) => s + zeilenRappen(p), 0) / 100
}

export function totale(positionen: Rechenposition[], mwstSatz: number, rundung5Rp: boolean) {
  const netto = positionen.reduce((s, p) => s + zeilenRappen(p), 0)
  const satz = hundertstel(mwstSatz)
  const mwst = rundung5Rp ? kaufmaennisch((netto * satz) / 50000) * 5 : kaufmaennisch((netto * satz) / 10000)
  return { netto: netto / 100, mwst: mwst / 100, total: (netto + mwst) / 100 }
}

export function preisFuer(l: Leistung, typ: Kundentyp): number {
  return { Privat: l.preis_privat, Firma: l.preis_firma, Verwaltung: l.preis_verwaltung }[typ]
}

export function positionAusLeistung(l: Leistung, typ: Kundentyp): Position {
  return {
    id: crypto.randomUUID(),
    leistung_id: l.id,
    beschreibung: l.beschreibung,
    menge: null,
    einheit: l.einheit,
    preis: preisFuer(l, typ),
    typ: l.einheit === 'pauschal' ? 'pauschal' : 'normal',
  }
}

/** Setzt alle Katalogpreise auf die Preisspalte des Kundentyps. */
export function preiseAnpassen(raeume: Raum<Position>[], katalog: Leistung[], typ: Kundentyp): Raum<Position>[] {
  const nachId = new Map(katalog.map((l) => [l.id, l]))
  return raeume.map((r) => ({
    ...r,
    positionen: r.positionen.map((p) => {
      const l = p.leistung_id ? nachId.get(p.leistung_id) : undefined
      return l ? { ...p, preis: preisFuer(l, typ) } : p
    }),
  }))
}
