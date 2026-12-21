import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Seite } from '../komponenten/Layout'
import { RaumName } from '../komponenten/RaeumeEditor'
import { Abfrage, Knopf, Leer, useMeldung } from '../komponenten/ui'
import { ok, useVorlagen } from '../lib/api'
import { fehlertext } from '../lib/fehler'
import { supabase } from '../lib/supabase'

export function vorlageNameFehler(liste: { id: string; name: string }[], name: string, ausser?: string) {
  const n = name.trim().toLowerCase()
  if (!n) return 'Bitte einen Namen eingeben.'
  return liste.some((v) => v.id !== ausser && v.name.toLowerCase() === n) ? 'Diese Vorlage gibt es bereits.' : null
}

export function Vorlagen() {
  const vorlagen = useVorlagen()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const [neu, setNeu] = useState(false)
  const anlegen = useMutation({
    mutationFn: (name: string) => ok<{ id: string }>(supabase.from('vorlagen').insert({ name }).select('id').single()),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: ['vorlagen'] })
      navigate(`/vorlagen/${id}`)
    },
    onError: (e) => melden(fehlertext(e), 'fehler'),
  })
  return (
    <Seite titel="Vorlagen" aktionen={<Knopf icon={Plus} laedt={anlegen.isPending} onClick={() => setNeu(true)}>Neue Vorlage</Knopf>}>
      <Abfrage q={vorlagen}>
        {(liste) => liste.length ? (
          <ul className="karte divide-y divide-linie overflow-hidden">
            {liste.map((v) => (
              <li key={v.id}>
                <Link to={`/vorlagen/${v.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-violett-hell/60">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{v.name}</span>
                    <span className="block text-sm text-grau">{v.raeume.join(', ') || 'Noch keine Räume'}</span>
                  </span>
                  <ChevronRight size={20} className="text-grau" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : <Leer>Noch keine Vorlagen. Eine Vorlage enthält Räume mit Leistungen und Standardmengen.</Leer>}
      </Abfrage>
      {neu && <RaumName titel="Neue Vorlage" knopf="Anlegen" pruefen={(n) => vorlageNameFehler(vorlagen.data ?? [], n)} onName={(n) => anlegen.mutate(n)} onZu={() => setNeu(false)} />}
    </Seite>
  )
}
