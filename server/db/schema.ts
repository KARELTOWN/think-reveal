import { pgTable, uuid, text, timestamp, integer, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  username: text('username').unique(),
  // Date du dernier changement de pseudo (NULL tant que l'utilisateur n'a jamais changé : le premier choix est libre).
  usernameChangedAt: timestamp('username_changed_at', { withTimezone: true }),
  // Lien public désactivé temporairement par son propriétaire (la page et l'API répondent comme s'il n'existait pas).
  linkDisabled: boolean('link_disabled').notNull().default(false),
  // Dernier mail de notification « nouveaux messages » envoyé à cet utilisateur.
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  // Incrémenté pour révoquer toutes les sessions de l'utilisateur (voir server/utils/session.ts).
  sessionVersion: integer('session_version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Sessions fermées par une déconnexion simple (`sid` du cookie). `expires_at` = date d'expiration maximale du
 * cookie : au-delà, la ligne est inutile et purgée par la maintenance horaire.
 */
export const revokedSessions = pgTable(
  'revoked_sessions',
  {
    sid: uuid('sid').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('revoked_sessions_expires_at_idx').on(t.expiresAt)],
)

/**
 * Anciens pseudos réservés 30 jours à leur ancien propriétaire (anti-usurpation). Les lignes expirées sont
 * ignorées par les routes et purgées par la maintenance horaire.
 */
export const reservedUsernames = pgTable(
  'reserved_usernames',
  {
    username: text('username').primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    reservedUntil: timestamp('reserved_until', { withTimezone: true }).notNull(),
  },
  (t) => [index('reserved_usernames_reserved_until_idx').on(t.reservedUntil)],
)

export const loginCodes = pgTable(
  'login_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('login_codes_email_idx').on(t.email)],
)

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    // HMAC (non réversible) de l'expéditeur : limite le spam et permet le blocage, jamais affichée.
    // Supprimée (NULL) après 24 h, sauf si le message est signalé.
    senderHash: text('sender_hash'),
    readAt: timestamp('read_at', { withTimezone: true }),
    reported: boolean('reported').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('messages_user_idx').on(t.userId, t.createdAt)],
)

/** Expéditeurs bloqués pour un destinataire, à la suite d'un signalement. */
export const blockedSenders = pgTable(
  'blocked_senders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    senderHash: text('sender_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('blocked_senders_user_sender_idx').on(t.userId, t.senderHash)],
)
