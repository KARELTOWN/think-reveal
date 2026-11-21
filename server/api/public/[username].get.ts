import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { USERNAME_RE } from '../../utils/validate'

// Inévitable : la page publique doit savoir si le lien existe (200 ou 404). Pseudo inconnu, format
// invalide et lien désactivé donnent exactement la même 404 (aucune différence observable).
export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username') ?? '').toLowerCase()
  const notFound = () => createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  if (!USERNAME_RE.test(username)) throw notFound()
  const db = await getDb()
  const [u] = await db
    .select({ username: schema.users.username })
    .from(schema.users)
    .where(and(eq(schema.users.username, username), eq(schema.users.linkDisabled, false)))
    .limit(1)
  if (!u) throw notFound()
  return u
})
