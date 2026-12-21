import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DokumentSpeicher, type Marke } from './speicher'

const lager = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => lager.get(k) ?? null,
  setItem: (k: string, v: string) => void lager.set(k, v),
  removeItem: (k: string) => void lager.delete(k),
})

const neu = (speichern: (s: string, m: Marke) => Promise<number>, version = 1, bearbeitung: string | null = null) =>
  new DokumentSpeicher<string>({ schluessel: 'k', stand: 'a', version, bearbeitung, speichern, ladeVersion: async () => 7, nachSpeichern: () => {} })

beforeEach(() => {
  lager.clear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('DokumentSpeicher', () => {
  it('fasst Änderungen zusammen und räumt den Entwurf auf', async () => {
    const senden = vi.fn(async (_: string, { version: v }: Marke) => v + 1)
    const s = neu(senden)
    s.aendern(() => 'b')
    s.aendern(() => 'c')
    expect(lager.get('k')).toContain('"c"')
    await vi.advanceTimersByTimeAsync(1000)
    expect(senden.mock.calls.map(([s, m]) => [s, m.version])).toEqual([['c', 1]])
    expect(s.lesen().status).toBe('gespeichert')
    expect(lager.size).toBe(0)
  })

  it('schickt Änderungen während des Speicherns mit neuer Version nach', async () => {
    const senden = vi.fn((_: string, { version: v }: Marke) => new Promise<number>((r) => setTimeout(() => r(v + 1), 500)))
    const s = neu(senden)
    s.aendern(() => 'b')
    await vi.advanceTimersByTimeAsync(900)
    s.aendern(() => 'c')
    await vi.advanceTimersByTimeAsync(5000)
    expect(senden.mock.calls.map(([s, m]) => [s, m.version])).toEqual([['b', 1], ['c', 2]])
    expect(s.lesen().status).toBe('gespeichert')
  })

  it('behält den Entwurf ohne Netz und reicht ihn nach', async () => {
    let netz = false
    const senden = vi.fn(async (_: string, { version: v }: Marke) => {
      if (!netz) throw new TypeError('Failed to fetch')
      return v + 1
    })
    const s = neu(senden)
    s.aendern(() => 'b')
    await vi.advanceTimersByTimeAsync(1000)
    expect(s.lesen().status).toBe('offline')
    expect(lager.get('k')).toContain('"b"')
    expect(neu(senden).lesen().stand).toBe('b') // nach einem Neustart der App
    netz = true
    await vi.advanceTimersByTimeAsync(11_000)
    expect(s.lesen().status).toBe('gespeichert')
  })

  it('überschreibt bei Konflikt nur auf Wunsch', async () => {
    const senden = vi.fn(async (_: string, { version: v }: Marke) => {
      if (v !== 7) throw { code: 'PT409', message: '' }
      return 8
    })
    const s = neu(senden)
    s.aendern(() => 'b')
    await vi.advanceTimersByTimeAsync(1000)
    expect(s.lesen().status).toBe('konflikt')
    s.aendern(() => 'c')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(senden).toHaveBeenCalledTimes(1)
    await s.ueberschreiben()
    expect(senden.mock.calls.at(-1)).toMatchObject(['c', { version: 7 }])
    expect(s.lesen().status).toBe('gespeichert')
  })

  it('meldet einen Konflikt, wenn der Entwurf auf einem alten Stand beruht', () => {
    lager.set('k', JSON.stringify({ version: 1, kennungen: ['x'], stand: 'alt' }))
    const s = neu(async (_, m) => m.version + 1, 3, 'y')
    expect(s.lesen()).toMatchObject({ stand: 'alt', status: 'konflikt' })
  })

  it('erkennt eine eigene Speicherung, deren Antwort verloren ging', async () => {
    const s = neu(async () => { throw new TypeError('Failed to fetch') })
    s.aendern(() => 'b')
    await vi.advanceTimersByTimeAsync(1000)
    const kennung = JSON.parse(lager.get('k')!).kennungen[0]
    const senden = vi.fn(async (_: string, m: Marke) => m.version + 1)
    const nachNeustart = neu(senden, 2, kennung) // der Server hatte doch gespeichert
    expect(nachNeustart.lesen()).toMatchObject({ stand: 'b', status: 'speichert' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(nachNeustart.lesen().status).toBe('gespeichert')
  })
})
