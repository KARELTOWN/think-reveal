import { Queue, Worker } from 'bullmq'
import nodemailer from 'nodemailer'
import { MAIL_QUEUE, NOTIFY_QUEUE, createRedis, enqueueMail, type MailJob, type NotifyJob } from '../server/queue/mail'
import { processDigest } from '../server/utils/digest'
import { purgeLoginCodes, purgeRevokedSessions, purgeReservedUsernames } from '../server/utils/maintenance'
import { checkEnv } from '../server/utils/env'
import { log } from '../server/utils/logger'
import { buildNewMessagesMail } from '../server/utils/notifyMail'
import { purgeSenderHashes } from '../server/utils/privacy'

checkEnv('worker')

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
    const siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000'
    await processDigest(job.data.userId, (email, n) => enqueueMail({ to: email, ...buildNewMessagesMail(n, siteUrl) }))
  },
  { connection: createRedis(), concurrency: 5 },
)
notifyWorker.on('failed', (job, err) => console.error(`[notify] échec (${job?.id}) : ${err.message}`))

/** Maintenance horaire : empreintes d'expéditeurs de plus de 24 h (sauf messages signalés) et codes de connexion expirés ou consommés de plus de 24 h, sessions révoquées expirées, réservations de pseudo expirées. */
const MAINTENANCE_QUEUE = 'maintenance'
await new Queue(MAINTENANCE_QUEUE, { connection: createRedis() }).upsertJobScheduler('purge-sender-hashes', { every: 60 * 60 * 1000 }, { name: 'purge' })
const maintenanceWorker = new Worker(
  MAINTENANCE_QUEUE,
  async () => {
    const hashes = await purgeSenderHashes()
    const codes = await purgeLoginCodes()
    const sessions = await purgeRevokedSessions()
    const pseudos = await purgeReservedUsernames()
    log('info', 'maintenance horaire', { empreintesSupprimees: hashes, codesSupprimes: codes, sessionsRevoqueesSupprimees: sessions, pseudosReservesSupprimes: pseudos })
  },
  { connection: createRedis() },
)
maintenanceWorker.on('failed', (job, err) => console.error(`[maintenance] échec : ${err.message}`))

// Erreurs de connexion Redis/BullMQ : journalisées, jamais fatales (ioredis se reconnecte).
for (const [name, w] of Object.entries({ mail: worker, notify: notifyWorker, maintenance: maintenanceWorker })) {
  w.on('error', (err) => log('warn', `[${name}] erreur du worker`, { error: err.message }))
}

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
