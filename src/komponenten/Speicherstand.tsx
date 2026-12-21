import { Check, CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import type { DokumentSpeicher, SpeicherStatus } from '../lib/speicher'
import { Bestaetigung, Knopf } from './ui'

const TEXT: Record<SpeicherStatus, string> = {
  gespeichert: 'Gespeichert',
  speichert: 'Wird gespeichert',
  offline: 'Offline, auf diesem Gerät gesichert',
  fehler: 'Nicht gespeichert',
  konflikt: 'Nicht gespeichert',
}
const ICON = { gespeichert: Check, speichert: LoaderCircle, offline: CloudOff, fehler: TriangleAlert, konflikt: TriangleAlert }

export function Speicherstand({ status, fehler, speicher, onNeuLaden }: {
  status: SpeicherStatus; fehler: string | null; speicher: DokumentSpeicher<any>; onNeuLaden: () => void
}) {
  const Icon = ICON[status]
  const [laedt, setLaedt] = useState(false)
  const farbe = status === 'offline' ? 'text-gold-dunkel' : status === 'fehler' || status === 'konflikt' ? 'text-rot' : 'text-grau'
  return (
    <>
      <span role="status" className={`flex items-center gap-1.5 text-sm font-medium ${farbe}`}>
        <Icon size={16} aria-hidden className={status === 'speichert' ? 'animate-spin' : ''} />{TEXT[status]}
      </span>
      {status === 'fehler' && (
        <div role="alert" className="flex basis-full flex-wrap items-center justify-between gap-2 rounded-lg bg-rot-hell p-3">
          {fehler}
          <Knopf variante="sekundaer" onClick={() => void speicher.jetzt()}>Erneut versuchen</Knopf>
        </div>
      )}
      {status === 'konflikt' && (
        <Bestaetigung
          titel="An anderer Stelle geändert" nein="Andere Version laden" ja="Meine Version behalten" laedt={laedt}
          onNein={onNeuLaden}
          onJa={() => { setLaedt(true); void speicher.ueberschreiben().finally(() => setLaedt(false)) }}
        >
          <p>Dieses Dokument wurde inzwischen auf einem anderen Gerät oder in einem anderen Fenster gespeichert. Welche Version soll gelten? Die andere geht verloren.</p>
          {fehler && <p role="alert" className="mt-3 text-rot">{fehler}</p>}
        </Bestaetigung>
      )}
    </>
  )
}
