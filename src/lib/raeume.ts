import type { Raum } from './typen'

export const RAUM_VORSCHLAEGE = [
  'Wohnzimmer', 'Küche', 'Schlafzimmer', 'Kinderzimmer', 'Zimmer 3', 'Korridor', 'Reduit',
  'Badezimmer', 'Türen', 'Treppenhaus', 'Fassade', 'Allgemein',
]

/** Baut Räume aus gespeicherter Reihenfolge und Positionen (bereits sortiert). */
export function gruppieren<Z extends { raum: string }, P>(
  namen: string[], zeilen: Z[], abbilden: (z: Z) => P,
): Raum<P>[] {
  const raeume = new Map<string, Raum<P>>()
  const raum = (name: string) => {
    let r = raeume.get(name)
    if (!r) raeume.set(name, (r = { id: crypto.randomUUID(), name, positionen: [] }))
    return r
  }
  namen.forEach(raum)
  for (const z of zeilen) raum(z.raum).positionen.push(abbilden(z))
  return [...raeume.values()]
}

export function flach<P>(raeume: Raum<P>[]): (P & { raum: string })[] {
  return raeume.flatMap((r) => r.positionen.map((p) => ({ ...p, raum: r.name })))
}

/** Raumnamen sind pro Dokument eindeutig, weil die Positionen nach Name gruppiert werden. */
export function raumNameFehler<P>(raeume: Raum<P>[], name: string, ausser?: string): string | null {
  const n = name.trim().toLowerCase()
  if (!n) return 'Bitte einen Namen eingeben.'
  return raeume.some((r) => r.id !== ausser && r.name.toLowerCase() === n)
    ? 'Diesen Raum gibt es bereits.'
    : null
}

export function verschieben<T extends { id: string }>(liste: T[], von: string, nach: string): T[] {
  const a = liste.findIndex((x) => x.id === von)
  const b = liste.findIndex((x) => x.id === nach)
  if (a < 0 || b < 0) return liste
  const neu = [...liste]
  neu.splice(b, 0, ...neu.splice(a, 1))
  return neu
}
