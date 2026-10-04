import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'

/** Empreinte non réversible de l'expéditeur (IP + agent), utilisée uniquement contre le spam. */
export function senderHash(event: H3Event) {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const ua = getRequestHeader(event, 'user-agent') ?? ''
  return createHash('sha256').update(`${ip}|${ua}|${process.env.NUXT_SESSION_PASSWORD ?? ''}`).digest('hex')
}
