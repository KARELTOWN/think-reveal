/**
 * Cache des images exportées (PNG) des cartes, indépendant du navigateur (testable sans canvas).
 *
 * But : le PNG est préparé au repos, hors du geste de l'utilisateur, pour que « Partager », « Copier » et « Télécharger »
 * n'aient plus rien à calculer au clic (navigator.share exige une activation utilisateur récente : on ne peut pas
 * attendre un export lent avant de l'appeler).
 *
 * - clé = thème + format + texte + pseudo + lien : toute modification donne une autre clé (les anciennes images restent
 *   valables si l'utilisateur revient en arrière, dans la limite de `max` entrées) ;
 * - une seule génération par clé, même avec plusieurs demandes simultanées ;
 * - les générations passent une par une (un seul canvas d'export partagé) ; une demande « urgente » (clic) passe devant
 *   les préparations de fond, et une préparation de fond en attente est abandonnée quand une plus récente arrive.
 */

export interface ExportSpec {
  theme: string
  format: string
  body: string
  username: string
  link: string
}

/** Clé de cache : séparateur U+0001, qui ne peut pas apparaître dans un message (normalisé côté serveur). */
export function exportKey(s: ExportSpec): string {
  return [s.theme, s.format, s.username, s.link, s.body].join('\u0001')
}

interface Job<V> {
  key: string
  spec: ExportSpec
  urgent: boolean
  promise: Promise<V>
  resolve: (v: V) => void
  reject: (e: unknown) => void
}

export function createExportCache<V>(generate: (spec: ExportSpec) => Promise<V>, opts: { max?: number; onChange?: () => void } = {}) {
  const max = opts.max ?? 6
  const done = new Map<string, V>() // ordre d'insertion = ancienneté (le plus ancien en premier)
  const jobs = new Map<string, Job<V>>() // en attente ou en cours
  const queue: Job<V>[] = []
  let running = false
  let generations = 0

  const touch = (key: string, v: V) => {
    done.delete(key)
    done.set(key, v)
    while (done.size > max) done.delete(done.keys().next().value as string)
  }

  async function pump() {
    if (running) return
    running = true
    try {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          generations++
          const v = await generate(job.spec)
          touch(job.key, v)
          jobs.delete(job.key)
          job.resolve(v)
        } catch (e) {
          jobs.delete(job.key)
          job.reject(e)
        }
        opts.onChange?.()
      }
    } finally {
      running = false
    }
  }

  function enqueue(spec: ExportSpec, urgent: boolean): Promise<V> {
    const key = exportKey(spec)
    const ready = done.get(key)
    if (ready !== undefined) {
      touch(key, ready)
      return Promise.resolve(ready)
    }
    const existing = jobs.get(key)
    if (existing) {
      if (urgent && !existing.urgent) {
        existing.urgent = true
        const i = queue.indexOf(existing)
        if (i > 0) { queue.splice(i, 1); queue.unshift(existing) } // pas encore démarrée : on la passe devant
      }
      return existing.promise
    }
    let resolve!: (v: V) => void
    let reject!: (e: unknown) => void
    const promise = new Promise<V>((res, rej) => { resolve = res; reject = rej })
    const job: Job<V> = { key, spec, urgent, promise, resolve, reject }
    jobs.set(key, job)
    if (urgent) queue.unshift(job)
    else {
      // Une seule préparation de fond en attente : la plus récente (l'utilisateur a changé de thème entre-temps).
      for (let i = queue.length - 1; i >= 0; i--) {
        const old = queue[i]!
        if (!old.urgent) { queue.splice(i, 1); jobs.delete(old.key); old.reject(new Error('superseded')) }
      }
      queue.push(job)
    }
    void pump()
    return promise
  }

  return {
    /** Image déjà prête pour cette clé (jamais de calcul). */
    peek(spec: ExportSpec): V | undefined {
      const v = done.get(exportKey(spec))
      return v
    },
    /** Image pour cette clé, tout de suite si prête, sinon générée en priorité (geste de l'utilisateur). */
    request(spec: ExportSpec): Promise<V> { return enqueue(spec, true) },
    /** Préparation de fond, sans bloquer personne ; les erreurs et abandons sont silencieux. */
    prefetch(spec: ExportSpec): void { enqueue(spec, false).catch(() => {}) },
    /** Vide le cache (les générations en cours se terminent mais leur résultat reste mémorisé). */
    clear() { done.clear(); opts.onChange?.() },
    get size() { return done.size },
    /** Nombre de générations réellement lancées (pour les tests et les mesures). */
    get generations() { return generations },
  }
}
