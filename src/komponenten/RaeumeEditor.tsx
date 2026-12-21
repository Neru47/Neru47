import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowUpDown, ChevronDown, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { RAUM_VORSCHLAEGE, raumNameFehler, verschieben } from '../lib/raeume'
import type { Raum } from '../lib/typen'
import { Bestaetigung, Dialog, Feld, IconKnopf, Knopf, Leer } from './ui'

/** Sortierbare Liste; gezogen wird nur am Griff, damit das Scrollen auf dem Handy frei bleibt. */
function Sortierbar<T extends { id: string }>({ liste, onListe, name, children }: {
  liste: T[]; onListe: (f: (alt: T[]) => T[]) => void; name: (t: T) => string
  children: (t: T, griff: ReactNode) => ReactNode
}) {
  const sensoren = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ende = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onListe((alt) => verschieben(alt, String(active.id), String(over.id)))
  }
  const text = (id: string | number) => {
    const t = liste.find((x) => x.id === id)
    return t ? name(t) : ''
  }
  return (
    <DndContext
      sensors={sensoren} collisionDetection={closestCenter} onDragEnd={ende}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      accessibility={{
        screenReaderInstructions: { draggable: 'Mit der Leertaste aufnehmen, mit den Pfeiltasten verschieben, mit der Leertaste ablegen, mit Escape abbrechen.' },
        announcements: {
          onDragStart: ({ active }) => `${text(active.id)} aufgenommen.`,
          onDragOver: ({ over }) => (over ? `Über ${text(over.id)}.` : undefined),
          onDragEnd: ({ active }) => `${text(active.id)} abgelegt.`,
          onDragCancel: () => 'Verschieben abgebrochen.',
        },
      }}
    >
      <SortableContext items={liste} strategy={verticalListSortingStrategy}>
        <ul className="divide-y divide-linie">
          {liste.map((t) => <Eintrag key={t.id} id={t.id} name={name(t)}>{(griff) => children(t, griff)}</Eintrag>)}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function Eintrag({ id, name, children }: { id: string; name: string; children: (griff: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const griff = (
    <button
      type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`${name || 'Position'} verschieben`}
      className="grid h-11 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-grau hover:bg-violett-hell"
    >
      <GripVertical size={20} aria-hidden />
    </button>
  )
  return (
    <li
      ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`bg-white ${isDragging ? 'relative z-10 rounded-lg shadow-lg ring-1 ring-violett' : ''}`}
    >
      {children(griff)}
    </li>
  )
}

export function RaeumeEditor<P extends { id: string }>({
  raeume, onRaeume, positionName, position, info, titelzeile, onHinzufuegen,
}: {
  raeume: Raum<P>[]
  onRaeume: (f: (alt: Raum<P>[]) => Raum<P>[]) => void
  positionName: (p: P) => string
  position: (p: P, w: { griff: ReactNode; aendern: (teil: Partial<P>) => void; loeschen: () => void }) => ReactNode
  /** Rechts im Raumkopf, z.B. das Zwischentotal */
  info?: (r: Raum<P>) => ReactNode
  titelzeile?: ReactNode
  onHinzufuegen: (raumId: string) => void
}) {
  const [zu, setZu] = useState<ReadonlySet<string>>(new Set())
  const [dialog, setDialog] = useState<
    { art: 'neu' } | { art: 'sortieren' } | { art: 'umbenennen' | 'loeschen'; raum: Raum<P> } | null
  >(null)
  const schliessen = () => setDialog(null)

  const aendereRaum = (id: string, f: (r: Raum<P>) => Raum<P>) =>
    onRaeume((alt) => alt.map((r) => (r.id === id ? f(r) : r)))
  const umschalten = (id: string) => {
    const neu = new Set(zu)
    if (!neu.delete(id)) neu.add(id)
    setZu(neu)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Räume</h2>
        <div className="flex gap-2">
          {raeume.length > 1 && <Knopf variante="sekundaer" icon={ArrowUpDown} onClick={() => setDialog({ art: 'sortieren' })}>Sortieren</Knopf>}
          <Knopf variante="sekundaer" icon={Plus} onClick={() => setDialog({ art: 'neu' })}>Raum</Knopf>
        </div>
      </div>

      {!raeume.length && <Leer aktion={<Knopf icon={Plus} onClick={() => setDialog({ art: 'neu' })}>Ersten Raum hinzufügen</Knopf>}>Noch keine Räume.</Leer>}

      {raeume.map((r) => {
        const offen = !zu.has(r.id)
        return (
          <section key={r.id} aria-label={r.name} className="karte overflow-hidden">
            <header className="flex items-center gap-1 bg-violett-hell/60 pr-1">
              <button type="button" aria-expanded={offen} onClick={() => umschalten(r.id)} className="flex min-h-13 min-w-0 flex-1 items-center gap-2 pl-3 text-left">
                <ChevronDown size={20} aria-hidden className={`shrink-0 text-violett transition-transform ${offen ? '' : '-rotate-90'}`} />
                <h3 className="truncate font-bold text-violett">{r.name}</h3>
                <span className="ml-auto pl-2 font-semibold whitespace-nowrap">{info?.(r)}</span>
              </button>
              <IconKnopf icon={Pencil} label={`${r.name} umbenennen`} onClick={() => setDialog({ art: 'umbenennen', raum: r })} />
              <IconKnopf icon={Trash2} label={`${r.name} löschen`} onClick={() => setDialog({ art: 'loeschen', raum: r })} />
            </header>
            {offen && (
              <>
                {r.positionen.length > 0 && titelzeile}
                <Sortierbar
                  liste={r.positionen} name={positionName}
                  onListe={(f) => aendereRaum(r.id, (x) => ({ ...x, positionen: f(x.positionen) }))}
                >
                  {(p, griff) => position(p, {
                    griff,
                    aendern: (teil) => aendereRaum(r.id, (x) => ({ ...x, positionen: x.positionen.map((q) => (q.id === p.id ? { ...q, ...teil } : q)) })),
                    loeschen: () => aendereRaum(r.id, (x) => ({ ...x, positionen: x.positionen.filter((q) => q.id !== p.id) })),
                  })}
                </Sortierbar>
                <div className={r.positionen.length ? 'border-t border-linie p-1' : 'p-1'}>
                  <Knopf variante="still" icon={Plus} aria-label={`Position in ${r.name} hinzufügen`} onClick={() => onHinzufuegen(r.id)}>Position hinzufügen</Knopf>
                </div>
              </>
            )}
          </section>
        )
      })}

      {dialog?.art === 'neu' && (
        <RaumName
          titel="Raum hinzufügen" knopf="Hinzufügen" vorschlaege={RAUM_VORSCHLAEGE.filter((v) => !raumNameFehler(raeume, v))}
          pruefen={(n) => raumNameFehler(raeume, n)} onZu={schliessen}
          onName={(name) => onRaeume((alt) => [...alt, { id: crypto.randomUUID(), name, positionen: [] }])}
        />
      )}
      {dialog?.art === 'umbenennen' && (
        <RaumName
          titel="Raum umbenennen" knopf="Umbenennen" start={dialog.raum.name}
          pruefen={(n) => raumNameFehler(raeume, n, dialog.raum.id)} onZu={schliessen}
          onName={(name) => aendereRaum(dialog.raum.id, (r) => ({ ...r, name }))}
        />
      )}
      {dialog?.art === 'loeschen' && (
        <Bestaetigung titel={`${dialog.raum.name} löschen?`} ja="Löschen" gefahr onZu={schliessen} onJa={() => {
          onRaeume((alt) => alt.filter((r) => r.id !== dialog.raum.id))
          schliessen()
        }}>
          {dialog.raum.positionen.length === 0 ? 'Der Raum enthält keine Positionen.'
            : dialog.raum.positionen.length === 1 ? 'Auch die Position darin wird entfernt.'
            : `Auch die ${dialog.raum.positionen.length} Positionen darin werden entfernt.`}
        </Bestaetigung>
      )}
      {dialog?.art === 'sortieren' && (
        <Dialog titel="Räume sortieren" onZu={schliessen} fuss={<Knopf onClick={schliessen}>Fertig</Knopf>}>
          <p className="mb-3 text-grau">Räume am Griff an die gewünschte Stelle ziehen.</p>
          <Sortierbar liste={raeume} name={(r) => r.name} onListe={onRaeume}>
            {(r, griff) => <div className="flex min-h-13 items-center gap-2 px-1 font-medium">{griff}{r.name}</div>}
          </Sortierbar>
        </Dialog>
      )}
    </div>
  )
}

export function RaumName({ titel, label = 'Name', knopf, start = '', vorschlaege = [], pruefen, onName, onZu }: {
  titel: string; label?: string; knopf: string; start?: string; vorschlaege?: string[]
  pruefen: (n: string) => string | null; onName: (n: string) => void; onZu: () => void
}) {
  const [name, setName] = useState(start)
  const [fehler, setFehler] = useState<string | null>(null)
  const absenden = (n: string) => {
    const f = pruefen(n)
    if (f) return setFehler(f)
    onName(n.trim())
    onZu()
  }
  return (
    <Dialog sperre titel={titel} onZu={onZu} fuss={
      <>
        <Knopf variante="sekundaer" onClick={onZu}>Abbrechen</Knopf>
        <Knopf type="submit" form="raumname">{knopf}</Knopf>
      </>
    }>
      {vorschlaege.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {vorschlaege.map((v) => <Knopf key={v} variante="sekundaer" className="font-medium!" onClick={() => absenden(v)}>{v}</Knopf>)}
        </div>
      )}
      <form id="raumname" onSubmit={(e) => { e.preventDefault(); absenden(name) }}>
        <Feld label={label} fehler={fehler}>
          <input className="eingabe" autoFocus={!vorschlaege.length} value={name} aria-invalid={!!fehler} onChange={(e) => { setName(e.target.value); setFehler(null) }} />
        </Feld>
      </form>
    </Dialog>
  )
}
