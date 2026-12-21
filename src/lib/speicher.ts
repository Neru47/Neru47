import { useEffect, useState, useSyncExternalStore } from 'react'
import { fehlercode, fehlertext, istNetzwerkfehler } from './fehler'

// Automatisches Speichern für die Editoren.
//
// Jede Änderung wird sofort im localStorage gesichert und kurz darauf an den Server
// geschickt. Ohne Verbindung bleibt der Entwurf auf dem Gerät und wird später
// nachgereicht. Hat jemand anderes inzwischen gespeichert, entscheidet der Benutzer.

/** Damit erkennt der Server, ob seit dem Laden jemand anderes gespeichert hat. */
export interface Marke {
  version: number
  /** Kennung dieses Editors */
  bearbeitung: string
  /** Kennungen, deren Speicherungen als eigene gelten */
  vorher: string[]
}

export type SpeicherStatus = 'gespeichert' | 'speichert' | 'offline' | 'fehler' | 'konflikt'

interface Optionen<T> {
  schluessel: string
  stand: T
  version: number
  /** Kennung der letzten Speicherung auf dem Server */
  bearbeitung: string | null
  speichern: (stand: T, marke: Marke) => Promise<number>
  ladeVersion: () => Promise<number>
  nachSpeichern: () => void
}

interface Entwurf<T> {
  version: number
  kennungen: string[]
  stand: T
}

interface Bild<T> {
  stand: T
  status: SpeicherStatus
  fehler: string | null
}

const VERZOEGERUNG = 800
const WIEDERHOLUNG = 10_000

const offene = new Map<string, DokumentSpeicher<any>>()

export class DokumentSpeicher<T> {
  private bild: Bild<T>
  private version: number
  private readonly kennung = crypto.randomUUID()
  private vorher: string[] = [this.kennung]
  private gesichert: T
  private timer: ReturnType<typeof setTimeout> | undefined
  private laeuft: Promise<void> | null = null
  private hoerer = new Set<() => void>()
  private inGebrauch = 0
  private verworfen = false

  constructor(private o: Optionen<T>) {
    this.version = o.version
    this.gesichert = o.stand
    this.bild = { stand: o.stand, status: 'gespeichert', fehler: null }
    const entwurf = this.leseEntwurf()
    if (entwurf) {
      // Auch wenn die Antwort der letzten eigenen Speicherung verloren ging, ist es kein Konflikt
      const passt = entwurf.version === o.version || (!!o.bearbeitung && entwurf.kennungen.includes(o.bearbeitung))
      this.vorher = [...entwurf.kennungen, this.kennung]
      this.bild = { stand: entwurf.stand, status: passt ? 'speichert' : 'konflikt', fehler: null }
      if (passt) this.planen(VERZOEGERUNG)
    }
  }

  /** Liefert den noch nicht fertig gespeicherten Stand desselben Dokuments oder einen neuen. */
  static hole<T>(o: Optionen<T>): DokumentSpeicher<T> {
    let s = offene.get(o.schluessel) as DokumentSpeicher<T> | undefined
    if (!s) offene.set(o.schluessel, (s = new DokumentSpeicher(o)))
    return s
  }

  halten() {
    this.inGebrauch++
    offene.set(this.o.schluessel, this)
    const versteckt = () => document.visibilityState === 'hidden' && void this.jetzt()
    const online = () => void this.jetzt()
    document.addEventListener('visibilitychange', versteckt)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', versteckt)
      window.removeEventListener('online', online)
      this.inGebrauch--
      void this.jetzt().then(() => this.aufraeumen())
    }
  }

  abonnieren = (f: () => void) => {
    this.hoerer.add(f)
    return () => void this.hoerer.delete(f)
  }
  lesen = () => this.bild

  aendern = (f: (stand: T) => T) => {
    const stand = f(this.bild.stand)
    if (stand === this.bild.stand) return
    const konflikt = this.bild.status === 'konflikt'
    this.setze({ stand, status: konflikt ? 'konflikt' : 'speichert', fehler: null })
    this.schreibeEntwurf()
    if (!konflikt) this.planen(VERZOEGERUNG)
  }

  /** Speichert sofort. true = alles ist auf dem Server. */
  jetzt = async (): Promise<boolean> => {
    clearTimeout(this.timer)
    while (this.laeuft) await this.laeuft
    if (this.verworfen || this.bild.status === 'konflikt') return false
    if (this.bild.stand !== this.gesichert) {
      this.laeuft = this.sende().finally(() => (this.laeuft = null))
      await this.laeuft
    }
    return this.bild.stand === this.gesichert
  }

  /** Konflikt: eigenen Stand über den fremden schreiben. */
  ueberschreiben = async () => {
    try {
      this.version = await this.o.ladeVersion()
      this.setze({ ...this.bild, status: 'speichert', fehler: null })
      this.schreibeEntwurf()
      await this.jetzt()
    } catch (e) {
      this.setze({ ...this.bild, fehler: fehlertext(e) })
    }
  }

  /** Lokale Änderungen aufgeben (neu laden oder Dokument gelöscht). */
  verwerfen = () => {
    clearTimeout(this.timer)
    this.verworfen = true
    localStorage.removeItem(this.o.schluessel)
    if (offene.get(this.o.schluessel) === this) offene.delete(this.o.schluessel)
  }

  private async sende() {
    const { stand } = this.bild
    this.setze({ ...this.bild, status: 'speichert', fehler: null })
    try {
      this.version = await this.o.speichern(stand, { version: this.version, bearbeitung: this.kennung, vorher: this.vorher })
      this.vorher = [this.kennung]
      this.gesichert = stand
      if (this.verworfen) return
      if (this.bild.stand === stand) {
        localStorage.removeItem(this.o.schluessel)
        this.setze({ stand, status: 'gespeichert', fehler: null })
      } else {
        this.schreibeEntwurf()
        this.planen(VERZOEGERUNG)
      }
      this.o.nachSpeichern()
      this.aufraeumen()
    } catch (e) {
      if (this.verworfen) return
      if (fehlercode(e) === 'PT409') this.setze({ ...this.bild, status: 'konflikt' })
      else if (istNetzwerkfehler(e)) {
        this.setze({ ...this.bild, status: 'offline' })
        this.planen(WIEDERHOLUNG)
      } else this.setze({ ...this.bild, status: 'fehler', fehler: fehlertext(e) })
    }
  }

  // Solange etwas offen ist, bleibt der Speicher registriert, auch wenn die Seite verlassen wurde.
  private aufraeumen() {
    const wartet = this.bild.status === 'speichert' || this.bild.status === 'offline'
    if (!this.inGebrauch && !wartet && offene.get(this.o.schluessel) === this) offene.delete(this.o.schluessel)
  }

  private planen(ms: number) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.jetzt(), ms)
  }

  private setze(bild: Bild<T>) {
    this.bild = bild
    this.hoerer.forEach((f) => f())
  }

  private schreibeEntwurf() {
    try {
      localStorage.setItem(this.o.schluessel, JSON.stringify({ version: this.version, kennungen: this.vorher, stand: this.bild.stand } satisfies Entwurf<T>))
    } catch {
      // Speicher voll oder gesperrt: das Speichern auf dem Server läuft trotzdem
    }
  }

  private leseEntwurf(): Entwurf<T> | null {
    try {
      return JSON.parse(localStorage.getItem(this.o.schluessel) ?? 'null')
    } catch {
      return null
    }
  }
}

export function useDokumentSpeicher<T>(optionen: Optionen<T>) {
  const [speicher] = useState(() => DokumentSpeicher.hole(optionen))
  useEffect(() => speicher.halten(), [speicher])
  const bild = useSyncExternalStore(speicher.abonnieren, speicher.lesen)
  return { ...bild, speicher }
}
