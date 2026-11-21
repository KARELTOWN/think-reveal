/**
 * Validation des variables d'environnement au démarrage : échoue tôt avec un message clair
 * plutôt qu'à la première requête. `app` (serveur Nuxt) exige les quatre variables, `worker` seulement
 * celles qu'il utilise (base et Redis).
 */
export function envProblems(kind: 'app' | 'worker', env: NodeJS.ProcessEnv = process.env) {
  const problems: string[] = []
  const url = (name: string, protocols: string[]) => {
    const v = env[name]
    if (!v) return problems.push(`${name} manquant.`)
    try {
      const p = new URL(v).protocol.replace(':', '')
      if (!protocols.includes(p)) problems.push(`${name} invalide : le schéma doit être ${protocols.join(' ou ')}://.`)
    } catch {
      problems.push(`${name} invalide : ce n'est pas une URL.`)
    }
  }
  url('DATABASE_URL', ['postgres', 'postgresql'])
  url('REDIS_URL', ['redis', 'rediss'])
  if (kind === 'app') {
    const secret = (name: string) => {
      const v = env[name]
      if (!v) problems.push(`${name} manquant.`)
      else if (v.length < 32) problems.push(`${name} trop court (32 caractères minimum).`)
    }
    secret('NUXT_SESSION_PASSWORD')
    secret('SENDER_HASH_SECRET')
  }
  return problems
}

/** Lève une erreur claire si l'environnement est invalide. */
export function checkEnv(kind: 'app' | 'worker') {
  const problems = envProblems(kind)
  if (problems.length) {
    throw new Error(`Configuration invalide (voir .env.example) :\n- ${problems.join('\n- ')}`)
  }
}
