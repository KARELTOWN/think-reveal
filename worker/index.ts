import { Queue, Worker } from 'bullmq'
import nodemailer from 'nodemailer'
import { and, eq, gt, count } from 'drizzle-orm'
import { MAIL_QUEUE, NOTIFY_QUEUE, createRedis, enqueueMail, type MailJob, type NotifyJob } from '../server/queue/mail'
import { getDb, schema } from '../server/db'
import { buildNewMessagesMail } from '../server/utils/notifyMail'
import { purgeSenderHashes } from '../server/utils/privacy'

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'localhost',
  port: Number(process.env.SMTP_PORT || 1025),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
})

const worker = new Worker<MailJob>(
  MAIL_QUEUE,
  async (job) => {
    await transport.sendMail({
      from: process.env.MAIL_FROM || 'ThinkReveal <no-reply@thinkreveal.local>',
      to: job.data.to,
      subject: job.data.subject,
      text: job.data.text,
      html: job.data.html,
    })
  },
  { connection: createRedis(), concurrency: 5 },
)

/** Envoie un seul mail récapitulant les messages reçus depuis la dernière notification. */
const notifyWorker = new Worker<NotifyJob>(
  NOTIFY_QUEUE,
  async (job) => {
    const db = await getDb()
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, job.data.userId)).limit(1)
    if (!user) return
    const since = user.notifiedAt ?? new Date(0)
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.messages)
      .where(and(eq(schema.messages.userId, user.id), gt(schema.messages.createdAt, since)))
    if (!n) return
    await enqueueMail({ to: user.email, ...buildNewMessagesMail(n, process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000') })
    await db.update(schema.users).set({ notifiedAt: new Date() }).where(eq(schema.users.id, user.id))
  },
  { connection: createRedis(), concurrency: 5 },
)
notifyWorker.on('failed', (job, err) => console.error(`[notify] échec (${job?.id}) : ${err.message}`))

/** Maintenance horaire : supprime les empreintes d'expéditeurs de plus de 24 h (sauf messages signalés). */
const MAINTENANCE_QUEUE = 'maintenance'
await new Queue(MAINTENANCE_QUEUE, { connection: createRedis() }).upsertJobScheduler('purge-sender-hashes', { every: 60 * 60 * 1000 }, { name: 'purge' })
const maintenanceWorker = new Worker(
  MAINTENANCE_QUEUE,
  async () => {
    const n = await purgeSenderHashes()
    console.log(`[maintenance] ${n} empreinte(s) supprimée(s)`)
  },
  { connection: createRedis() },
)
maintenanceWorker.on('failed', (job, err) => console.error(`[maintenance] échec : ${err.message}`))

worker.on('completed', (job) => console.log(`[mail] envoyé (${job.id})`))
worker.on('failed', (job, err) =>
  console.error(`[mail] échec tentative ${job?.attemptsMade}/${job?.opts.attempts} (${job?.id}) : ${err.message}`),
)

const stop = async () => {
  await Promise.all([worker.close(), notifyWorker.close(), maintenanceWorker.close()])
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('[mail] worker démarré')
