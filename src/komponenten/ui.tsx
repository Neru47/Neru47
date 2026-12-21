import { LoaderCircle, X, type LucideIcon } from 'lucide-react'
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from 'react'
import { fehlertext } from '../lib/fehler'
import { formatMenge, parseZahl } from '../lib/format'
import type { OffertStatus, RechnungStatus } from '../lib/typen'

const VARIANTEN = {
  primaer: 'bg-violett text-white hover:bg-violett-dunkel',
  sekundaer: 'border border-linie bg-white text-tinte hover:bg-violett-hell',
  still: 'text-violett hover:bg-violett-hell',
  gefahr: 'bg-rot text-white hover:brightness-90',
}

export function knopfKlasse(variante: keyof typeof VARIANTEN = 'primaer') {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 font-semibold transition-colors disabled:opacity-50 ${VARIANTEN[variante]}`
}

export function Knopf({
  variante = 'primaer', icon: Icon, laedt, children, className = '', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTEN; icon?: LucideIcon; laedt?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || laedt} className={`${knopfKlasse(variante)} ${className}`}>
      {laedt ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : Icon && <Icon size={20} aria-hidden />}
      {children}
    </button>
  )
}

export function IconKnopf({
  icon: Icon, label, className = '', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} {...rest}
      className={`inline-grid size-11 shrink-0 place-items-center rounded-lg text-grau hover:bg-violett-hell hover:text-violett disabled:opacity-40 ${className}`}
    >
      <Icon size={20} aria-hidden />
    </button>
  )
}

export function Feld({ label, hinweis, fehler, children, className = '' }: {
  label: string; hinweis?: string; fehler?: string | null; children: ReactNode; className?: string
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {fehler ? <span className="mt-1 block text-sm text-rot">{fehler}</span>
        : hinweis && <span className="mt-1 block text-sm text-grau">{hinweis}</span>}
    </label>
  )
}

/** Zahleneingabe mit Schweizer Format; meldet nur gültige Werte weiter. */
export function ZahlFeld({ wert, onWert, format = formatMenge, className = '', ...rest }: {
  wert: number | null; onWert: (n: number | null) => void; format?: (n: number) => string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState<string | null>(null)
  const anzeige = wert === null ? '' : format(wert)
  return (
    <input
      {...rest}
      type="text" inputMode="decimal" autoComplete="off"
      className={`eingabe text-right ${className}`}
      value={text ?? anzeige}
      aria-invalid={text !== null && parseZahl(text) === undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value)
        const n = parseZahl(e.target.value)
        if (n !== undefined) onWert(n)
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

export function Dialog({ titel, onZu, children, fuss, sperre }: {
  titel: string; children: ReactNode; fuss?: ReactNode
  /** Fehlt onZu, muss im Dialog eine Wahl getroffen werden */
  onZu?: () => void
  /** Schliesst nicht beim Tippen neben den Dialog (für Formulare) */
  sperre?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
      d.close()
    }
  }, [])
  return (
    <dialog
      ref={ref} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onZu?.() }}
      onMouseDown={(e) => !sperre && e.target === ref.current && onZu?.()}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-2xl bg-white text-tinte sm:m-auto sm:max-w-xl sm:rounded-2xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-linie py-2 pr-2 pl-4">
          <h2 id={id} className="text-lg font-semibold">{titel}</h2>
          {onZu ? <IconKnopf icon={X} label="Schliessen" onClick={onZu} /> : <span className="h-11" />}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {fuss && (
          <footer className="flex flex-wrap justify-end gap-2 border-t border-linie p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {fuss}
          </footer>
        )}
      </div>
    </dialog>
  )
}

export function Bestaetigung({ titel, children, ja, nein = 'Abbrechen', gefahr, laedt, onJa, onNein, onZu }: {
  titel: string; children: ReactNode; ja: string; nein?: string; gefahr?: boolean; laedt?: boolean
  onJa: () => void; onNein?: () => void; onZu?: () => void
}) {
  return (
    <Dialog titel={titel} onZu={onZu} fuss={
      <>
        <Knopf variante="sekundaer" onClick={onNein ?? onZu}>{nein}</Knopf>
        <Knopf variante={gefahr ? 'gefahr' : 'primaer'} laedt={laedt} onClick={onJa}>{ja}</Knopf>
      </>
    }>
      <div className="text-grau">{children}</div>
    </Dialog>
  )
}

const STATUS_FARBE: Record<OffertStatus | RechnungStatus, string> = {
  Entwurf: 'bg-grund text-grau ring-1 ring-linie ring-inset',
  Versendet: 'bg-violett-hell text-violett',
  Angenommen: 'bg-gruen-hell text-gruen',
  Abgelehnt: 'bg-rot-hell text-rot',
  Offen: 'bg-violett-hell text-violett',
  Bezahlt: 'bg-gruen-hell text-gruen',
  Gemahnt: 'bg-gold-hell text-gold-dunkel',
}

export function StatusMarke({ status }: { status: OffertStatus | RechnungStatus }) {
  return <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium ${STATUS_FARBE[status]}`}>{status}</span>
}

export function Laden() {
  return (
    <div role="status" className="grid place-items-center py-16 text-violett">
      <LoaderCircle className="animate-spin" aria-hidden />
      <span className="sr-only">Wird geladen</span>
    </div>
  )
}

export function Fehlerkarte({ fehler, onNochmal }: { fehler: unknown; onNochmal?: () => void }) {
  return (
    <div role="alert" className="karte flex flex-wrap items-center justify-between gap-3 p-4">
      <p>{fehlertext(fehler)}</p>
      {onNochmal && <Knopf variante="sekundaer" onClick={onNochmal}>Erneut versuchen</Knopf>}
    </div>
  )
}

export function Leer({ children, aktion }: { children: ReactNode; aktion?: ReactNode }) {
  return (
    <div className="karte flex flex-col items-center gap-4 px-4 py-10 text-center text-grau">
      <p className="max-w-sm">{children}</p>
      {aktion}
    </div>
  )
}

/** Zeigt Laden, Fehler oder den Inhalt einer Abfrage. */
export function Abfrage<T>({ q, children }: {
  q: { data: T | undefined; error: unknown; refetch: () => unknown }; children: (daten: T) => ReactNode
}) {
  if (q.data !== undefined) return <>{children(q.data)}</>
  if (q.error) return <Fehlerkarte fehler={q.error} onNochmal={() => void q.refetch()} />
  return <Laden />
}

export function Filter<T extends string>({ label, werte, wert, onWert }: {
  label: string; werte: readonly T[]; wert: T | null; onWert: (w: T | null) => void
}) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
      {[null, ...werte].map((w) => (
        <button
          key={w ?? 'alle'} type="button" aria-pressed={wert === w} onClick={() => onWert(w)}
          className="min-h-11 shrink-0 rounded-lg border border-linie bg-white px-4 font-medium text-grau aria-pressed:border-violett aria-pressed:bg-violett aria-pressed:text-white"
        >
          {w ?? 'Alle'}
        </button>
      ))}
    </div>
  )
}

// --- Kurze Meldungen -----------------------------------------------------------

type Melden = (text: string, art?: 'ok' | 'fehler') => void
const MeldungContext = createContext<Melden>(() => {})
export const useMeldung = () => useContext(MeldungContext)

export function MeldungProvider({ children }: { children: ReactNode }) {
  const [meldung, setMeldung] = useState<{ text: string; art: 'ok' | 'fehler' } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const melden = useCallback<Melden>((text, art = 'ok') => {
    clearTimeout(timer.current)
    setMeldung({ text, art })
    timer.current = setTimeout(() => setMeldung(null), art === 'fehler' ? 7000 : 3000)
  }, [])
  return (
    <MeldungContext value={melden}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 flex justify-center">
        {meldung && (
          <p className={`rounded-lg px-4 py-3 font-medium text-white shadow-lg ${meldung.art === 'fehler' ? 'bg-rot' : 'bg-tinte'}`}>
            {meldung.text}
          </p>
        )}
      </div>
    </MeldungContext>
  )
}
