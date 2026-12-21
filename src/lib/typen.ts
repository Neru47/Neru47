export const KUNDENTYPEN = ['Privat', 'Firma', 'Verwaltung'] as const
export type Kundentyp = (typeof KUNDENTYPEN)[number]

export const EINHEITEN = ['m²', 'm', 'Stk', 'Std', 'pauschal', ''] as const
export type Einheit = (typeof EINHEITEN)[number]

export const OFFERT_STATUS = ['Entwurf', 'Versendet', 'Angenommen', 'Abgelehnt'] as const
export type OffertStatus = (typeof OFFERT_STATUS)[number]

export type RechnungStatus = 'Offen' | 'Bezahlt' | 'Gemahnt'
export type PositionsTyp = 'normal' | 'pauschal' | 'nach_aufwand'

export interface Kunde {
  id: string
  kundennr: string
  name_firma: string
  kontaktperson: string
  strasse: string
  plz: string
  ort: string
  telefon: string
  email: string
  kundentyp: Kundentyp
  notizen: string
}

export interface Leistung {
  id: string
  code: string | null
  beschreibung: string
  einheit: Einheit
  preis_privat: number
  preis_firma: number
  preis_verwaltung: number
  aktiv: boolean
}

export interface Position {
  id: string
  leistung_id: string | null
  beschreibung: string
  menge: number | null
  einheit: Einheit
  preis: number | null
  typ: PositionsTyp
}

export interface VorlagePosition {
  id: string
  leistung_id: string
  standardmenge: number | null
}

export interface OffertKopf {
  kunde_id: string
  objekt: string
  status: OffertStatus
  datum: string
  gueltig_bis: string
}

export interface Offerte {
  id: string
  offertnr: string
  version: number
  bearbeitung: string | null
  mwst_satz: number
  mwst_rundung_5rp: boolean
  kopf: OffertKopf
  raeume: Raum<Position>[]
}

export interface Vorlage {
  id: string
  version: number
  bearbeitung: string | null
  name: string
  raeume: Raum<VorlagePosition>[]
}

export interface Raum<P> {
  id: string
  name: string
  positionen: P[]
}

export interface OffertZeile {
  id: string
  offertnr: string
  datum: string
  gueltig_bis: string
  status: OffertStatus
  objekt: string
  kunde_id: string
  kunde_name: string
  geaendert_am: string
  total: number
}

export interface RechnungZeile {
  id: string
  rechnungsnr: string
  datum: string
  faellig_am: string
  status: RechnungStatus
  objekt: string
  total: number
}

export interface Einstellungen {
  firma_id: string
  firmenname: string
  strasse: string
  plz: string
  ort: string
  telefon: string
  email: string
  website: string
  mwst_nr: string
  iban: string
  logo: string | null
  mwst_satz: number
  mwst_rundung_5rp: boolean
  zahlungsfrist_tage: number
  offerte_gueltig_tage: number
  einleitungstext: string
  schlusstext_offerte: string
  schlusstext_rechnung: string
  grussformel: string
}

export interface Mitglied {
  user_id: string
  firma_id: string
  email: string
  rolle: 'inhaber' | 'mitarbeiter'
}
