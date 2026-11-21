import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { badRequest, readJsonObject } from '../../utils/validate'

// Désactive / réactive temporairement le lien public : tant qu'il est désactivé, la page et l'API
// publiques répondent 404, comme pour un pseudo inconnu.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const { disabled } = await readJsonObject(event)
  if (typeof disabled !== 'boolean') throw badRequest('Valeur invalide.')
  const db = await getDb()
  await db.update(schema.users).set({ linkDisabled: disabled }).where(eq(schema.users.id, user.id))
  return { disabled }
})
