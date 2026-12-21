import { useQuery, type QueryClient } from '@tanstack/react-query'
import { flach, gruppieren } from './raeume'
import type { Marke } from './speicher'
import { supabase } from './supabase'
import type {
  Einstellungen, Kunde, Leistung, Mitglied, Offerte, OffertKopf, OffertZeile, Position, Raum,
  RechnungZeile, Vorlage, VorlagePosition,
} from './typen'

type Antwort<T> = PromiseLike<{ data: T | null; error: unknown }>

export async function ok<T>(anfrage: Antwort<T>): Promise<T> {
  const { data, error } = await anfrage
  if (error) throw error
  return data as T
}

/**
 * Lädt eine Liste nach dem Speichern neu. Ein allererster Ladevorgang, der noch läuft,
 * wird von invalidateQueries nicht neu gestartet und würde den alten Stand liefern;
 * deshalb zuerst abbrechen.
 */
export async function auffrischen(queryClient: QueryClient, queryKey: string[]) {
  await queryClient.cancelQueries({ queryKey })
  await queryClient.invalidateQueries({ queryKey })
}

/** Supabase liefert höchstens 1000 Zeilen pro Anfrage; hier werden alle Seiten geholt. */
async function alle<T>(seite: (von: number, bis: number) => Antwort<unknown[]>): Promise<T[]> {
  const zeilen: T[] = []
  for (;;) {
    const teil = (await ok(seite(zeilen.length, zeilen.length + 999))) as T[]
    zeilen.push(...teil)
    if (teil.length < 1000) return zeilen
  }
}

// --- Stammdaten -----------------------------------------------------------

export const useMitglied = (userId: string | undefined) =>
  useQuery({
    queryKey: ['mitglied', userId],
    enabled: !!userId,
    queryFn: () => ok<Mitglied | null>(supabase.from('mitglieder').select('*').eq('user_id', userId!).maybeSingle()),
  })

export const useKunden = () =>
  useQuery({
    queryKey: ['kunden'],
    queryFn: () => alle<Kunde>((a, b) => supabase.from('kunden').select('*').order('name_firma').order('id').range(a, b)),
  })

export const useKunde = (id: string) =>
  useQuery({
    queryKey: ['kunden', id],
    queryFn: () => ok<Kunde>(supabase.from('kunden').select('*').eq('id', id).single()),
  })

export const useLeistungen = () =>
  useQuery({
    queryKey: ['leistungen'],
    queryFn: () =>
      alle<Leistung>((a, b) => supabase.from('leistungen').select('*').order('code').order('id').range(a, b)),
  })

export const useEinstellungen = () =>
  useQuery({
    queryKey: ['einstellungen'],
    queryFn: () => ok<Einstellungen>(supabase.from('einstellungen').select('*').single()),
  })

// --- Vorlagen ---------------------------------------------------------------

export interface VorlageZeile {
  id: string
  name: string
  raeume: string[]
}

export const useVorlagen = () =>
  useQuery({
    queryKey: ['vorlagen'],
    queryFn: () => ok<VorlageZeile[]>(supabase.from('vorlagen').select('id, name, raeume').order('name')),
  })

export async function ladeVorlage(id: string): Promise<Vorlage> {
  const v = await ok<{
    id: string; version: number; bearbeitung: string | null; name: string; raeume: string[]
    vorlage_positionen: (VorlagePosition & { raum: string })[]
  }>(
    supabase
      .from('vorlagen')
      .select('id, version, bearbeitung, name, raeume, vorlage_positionen(id, raum, leistung_id, standardmenge)')
      .order('sortierung', { referencedTable: 'vorlage_positionen' })
      .eq('id', id)
      .single(),
  )
  return {
    id: v.id,
    version: v.version,
    bearbeitung: v.bearbeitung,
    name: v.name,
    raeume: gruppieren(v.raeume, v.vorlage_positionen, ({ raum: _, ...p }) => p),
  }
}

export function speichereVorlage(id: string, m: Marke, name: string, raeume: Raum<VorlagePosition>[]) {
  return ok<number>(
    supabase.rpc('vorlage_speichern', {
      p_id: id, p_version: m.version, p_bearbeitung: m.bearbeitung, p_vorher: m.vorher, p_name: name, p_raeume: raeume.map((r) => r.name), p_positionen: flach(raeume),
    }),
  )
}

// --- Offerten -----------------------------------------------------------------

export const useOfferten = (kundeId?: string) =>
  useQuery({
    queryKey: ['offerten', { kundeId }],
    queryFn: () =>
      alle<OffertZeile>((a, b) => {
        let q = supabase.from('offerten_uebersicht').select('*')
        if (kundeId) q = q.eq('kunde_id', kundeId)
        return q.order('datum', { ascending: false }).order('offertnr', { ascending: false }).range(a, b)
      }),
  })

export const useRechnungen = (kundeId: string) =>
  useQuery({
    queryKey: ['rechnungen', { kundeId }],
    queryFn: () =>
      alle<RechnungZeile>((a, b) =>
        supabase.from('rechnungen_uebersicht').select('*').eq('kunde_id', kundeId)
          .order('datum', { ascending: false }).order('rechnungsnr', { ascending: false }).range(a, b),
      ),
  })

export async function ladeOfferte(id: string): Promise<Offerte> {
  const o = await ok<
    OffertKopf & {
      id: string; offertnr: string; version: number; bearbeitung: string | null; mwst_satz: number; mwst_rundung_5rp: boolean
      raeume: string[]; positionen: (Position & { raum: string })[]
    }
  >(
    supabase
      .from('offerten')
      .select(
        'id, offertnr, version, bearbeitung, mwst_satz, mwst_rundung_5rp, raeume, kunde_id, objekt, status, datum, gueltig_bis, ' +
          'positionen(id, raum, leistung_id, beschreibung, menge, einheit, preis, typ)',
      )
      .order('sortierung', { referencedTable: 'positionen' })
      .eq('id', id)
      .single() as unknown as Antwort<never>,
  )
  return {
    id: o.id,
    offertnr: o.offertnr,
    version: o.version,
    bearbeitung: o.bearbeitung,
    mwst_satz: o.mwst_satz,
    mwst_rundung_5rp: o.mwst_rundung_5rp,
    kopf: { kunde_id: o.kunde_id, objekt: o.objekt, status: o.status, datum: o.datum, gueltig_bis: o.gueltig_bis },
    raeume: gruppieren(o.raeume, o.positionen, ({ raum: _, ...p }) => p),
  }
}

export function speichereOfferte(id: string, m: Marke, kopf: OffertKopf, raeume: Raum<Position>[]) {
  return ok<number>(
    supabase.rpc('offerte_speichern', {
      p_id: id, p_version: m.version, p_bearbeitung: m.bearbeitung, p_vorher: m.vorher, p_kopf: kopf, p_raeume: raeume.map((r) => r.name), p_positionen: flach(raeume),
    }),
  )
}

export async function ladeVersion(tabelle: 'offerten' | 'vorlagen', id: string): Promise<number> {
  return (await ok<{ version: number }>(supabase.from(tabelle).select('version').eq('id', id).single())).version
}
