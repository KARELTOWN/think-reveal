import { describe, expect, it } from 'vitest'
import { createExportCache, exportKey, type ExportSpec } from '../app/utils/exportCache'

const spec = (over: Partial<ExportSpec> = {}): ExportSpec => ({ theme: 'violet', format: 'story', body: 'Salut', username: 'karel', link: 'thinkreveal.fr/karel', ...over })

/** Générateur contrôlable : chaque appel attend qu'on le libère, ce qui permet de tester les demandes simultanées. */
function controlled() {
  const calls: { spec: ExportSpec; done: () => void; fail: (e: unknown) => void }[] = []
  const generate = (s: ExportSpec) => new Promise<string>((res, rej) => {
    calls.push({ spec: s, done: () => res(exportKey(s)), fail: rej })
  })
  return { calls, generate }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('exportKey', () => {
  it('change avec le thème, le format, le texte, le pseudo et le lien', () => {
    const base = exportKey(spec())
    for (const over of [{ theme: 'neon' }, { format: 'square' }, { body: 'Autre' }, { username: 'zoe' }, { link: 'x.fr/zoe' }]) {
      expect(exportKey(spec(over))).not.toBe(base)
    }
  })
  it('est stable et ne confond pas deux champs voisins', () => {
    expect(exportKey(spec())).toBe(exportKey(spec()))
    expect(exportKey(spec({ username: 'ab', link: 'c' }))).not.toBe(exportKey(spec({ username: 'a', link: 'bc' })))
  })
})

describe('createExportCache', () => {
  it('une seule génération par clé, même avec plusieurs demandes simultanées', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    const a = cache.request(spec())
    const b = cache.request(spec())
    cache.prefetch(spec())
    await tick()
    expect(calls).toHaveLength(1)
    calls[0]!.done()
    expect(await a).toBe(await b)
    expect(cache.generations).toBe(1)
  })

  it('une image prête est rendue sans nouveau calcul (peek puis request)', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    expect(cache.peek(spec())).toBeUndefined()
    const p = cache.request(spec())
    await tick()
    calls[0]!.done()
    await p
    expect(cache.peek(spec())).toBe(exportKey(spec()))
    expect(await cache.request(spec())).toBe(exportKey(spec()))
    expect(cache.generations).toBe(1)
  })

  it("invalidation : une autre clé (thème, format, texte) régénère, l'ancienne reste valable", async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    const run = async (s: ExportSpec) => { const p = cache.request(s); await tick(); calls[calls.length - 1]!.done(); return p }
    await run(spec())
    await run(spec({ theme: 'neon' }))
    await run(spec({ format: 'square' }))
    await run(spec({ body: 'Nouveau texte' }))
    expect(cache.generations).toBe(4)
    expect(cache.peek(spec())).toBeDefined() // retour au thème initial : pas de recalcul
    await cache.request(spec())
    expect(cache.generations).toBe(4)
  })

  it('clear() vide le cache', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    const p = cache.request(spec())
    await tick(); calls[0]!.done(); await p
    cache.clear()
    expect(cache.peek(spec())).toBeUndefined()
    expect(cache.size).toBe(0)
  })

  it('limite la mémoire : les plus anciennes images sont oubliées', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate, { max: 2 })
    for (const theme of ['a', 'b', 'c']) { const p = cache.request(spec({ theme })); await tick(); calls[calls.length - 1]!.done(); await p }
    expect(cache.size).toBe(2)
    expect(cache.peek(spec({ theme: 'a' }))).toBeUndefined()
    expect(cache.peek(spec({ theme: 'c' }))).toBeDefined()
  })

  it('les générations passent une par une ; une demande urgente passe devant la préparation de fond', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    cache.prefetch(spec({ theme: 'p1' })) // démarre
    cache.prefetch(spec({ theme: 'p2' })) // en attente
    const urgent = cache.request(spec({ theme: 'click' }))
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['p1'])
    calls[0]!.done()
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['p1', 'click']) // p2 attendait avant, mais le clic passe devant
    calls[1]!.done()
    await urgent
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['p1', 'click', 'p2'])
    calls[2]!.done()
  })

  it("abandonne une préparation de fond en attente quand une plus récente arrive (changements rapides de thème)", async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    cache.prefetch(spec({ theme: 't1' })) // démarre tout de suite
    cache.prefetch(spec({ theme: 't2' })) // en attente...
    cache.prefetch(spec({ theme: 't3' })) // ...remplacée par t3
    await tick()
    calls[0]!.done()
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['t1', 't3'])
    calls[1]!.done()
    await tick()
    expect(cache.generations).toBe(2)
    // t2 abandonnée : une demande ultérieure la génère normalement
    const p = cache.request(spec({ theme: 't2' }))
    await tick()
    calls[2]!.done()
    await p
    expect(cache.generations).toBe(3)
  })

  it('une demande urgente sur une préparation en attente la promeut (une seule génération)', async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    cache.prefetch(spec({ theme: 'first' }))
    cache.prefetch(spec({ theme: 'second' }))
    const p = cache.request(spec({ theme: 'second' }))
    cache.prefetch(spec({ theme: 'third' })) // ne doit pas abandonner « second », devenue urgente
    await tick()
    calls[0]!.done()
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['first', 'second'])
    calls[1]!.done()
    await p
    await tick()
    expect(calls.map((c) => c.spec.theme)).toEqual(['first', 'second', 'third']) // « second » générée une seule fois
    calls[2]!.done()
  })

  it("une erreur de génération est transmise, n'est pas mise en cache et n'empêche pas la suite", async () => {
    const { calls, generate } = controlled()
    const cache = createExportCache(generate)
    const bad = cache.request(spec())
    await tick()
    calls[0]!.fail(new Error('toBlob'))
    await expect(bad).rejects.toThrow('toBlob')
    expect(cache.peek(spec())).toBeUndefined()
    const again = cache.request(spec())
    await tick()
    calls[1]!.done()
    expect(await again).toBe(exportKey(spec()))
  })

  it('onChange est appelé après chaque génération et après clear()', async () => {
    let changes = 0
    const { calls, generate } = controlled()
    const cache = createExportCache(generate, { onChange: () => { changes++ } })
    const p = cache.request(spec())
    await tick(); calls[0]!.done(); await p
    expect(changes).toBe(1)
    cache.clear()
    expect(changes).toBe(2)
  })
})
