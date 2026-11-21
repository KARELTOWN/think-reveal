type Level = 'debug' | 'info' | 'warn' | 'error'

/** Journal structuré minimal : une ligne JSON par événement (niveau, horodatage, message, champs). */
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, time: new Date().toISOString(), msg, ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

/** Message d'erreur sûr à journaliser (jamais la pile ni de données utilisateur). */
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
