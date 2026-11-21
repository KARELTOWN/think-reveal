import { and, count, desc, eq, isNull, lt, or, sql } from 'drizzle-orm'
import { getDb, schema } from '../../db'

const DEFAULT_LIMIT = 30
const MAX_LIMIT = 100
// Curseur : « horodatage exact (texte Postgres, microsecondes) | id » du dernier message de la page.
const CURSOR_RE = /^(\d{4}-\d{2}-\d{2}[ T][0-9:.]+(?:Z|[+-]\d{2}(?::?\d{2})?)?)\|([0-9a-f-]{36})$/i

// Ne renvoie jamais senderHash : l'anonymat est total.
// Pagination par curseur : ?limit=30&before=<nextCursor de la page précédente>, du plus récent au plus ancien.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const q = getQuery(event)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(Number(q.limit)) || DEFAULT_LIMIT))
  let cursor: { at: string; id: string } | undefined
  if (q.before !== undefined) {
    const m = typeof q.before === 'string' ? CURSOR_RE.exec(q.before) : null
    if (!m?.[1] || !m[2]) throw createError({ statusCode: 400, statusMessage: 'Curseur de pagination invalide.' })
    cursor = { at: m[1], id: m[2] }
  }
  const db = await getDb()
  const createdAtExact = sql<string>`${schema.messages.createdAt}::text`
  const rows = await db
    .select({ id: schema.messages.id, body: schema.messages.body, readAt: schema.messages.readAt, createdAt: schema.messages.createdAt, cursorAt: createdAtExact })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.userId, user.id),
        cursor
          ? or(
              lt(schema.messages.createdAt, sql`${cursor.at}::timestamptz`),
              and(eq(schema.messages.createdAt, sql`${cursor.at}::timestamptz`), lt(schema.messages.id, cursor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
    .limit(limit + 1)
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit)
  const last = page[page.length - 1]
  const [counts] = await db
    .select({ unread: count() })
    .from(schema.messages)
    .where(and(eq(schema.messages.userId, user.id), isNull(schema.messages.readAt)))
  return {
    items: page.map(({ cursorAt: _c, ...m }) => m),
    nextCursor: hasMore && last ? `${last.cursorAt}|${last.id}` : null,
    unread: counts?.unread ?? 0,
  }
})
