import { Queue } from 'bullmq'
import IORedis from 'ioredis'
import { log, errMsg } from '../utils/logger'

export const MAIL_QUEUE = 'mail'

export interface MailJob {
  to: string
  subject: string
  text: string
  html?: string
}

/** Options de réessai : 5 tentatives, attente exponentielle (5 s, 10 s, 20 s, 40 s). */
export const mailJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 5000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
}

export function createRedis() {
  const redis = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null })
  // Sans écouteur 'error', une coupure Redis ferait planter le processus ; ioredis se reconnecte seul.
  redis.on('error', (e) => log('warn', 'erreur de connexion Redis', { error: errMsg(e) }))
  return redis
}

let queue: Queue<MailJob> | undefined
export function getMailQueue() {
  return (queue ??= new Queue<MailJob>(MAIL_QUEUE, { connection: createRedis() }))
}

export async function enqueueMail(job: MailJob) {
  await getMailQueue().add('send', job, mailJobOptions)
}

export const NOTIFY_QUEUE = 'notify'
export const NOTIFY_DELAY_MS = Number(process.env.NOTIFY_DELAY_MS ?? 5 * 60 * 1000)

export interface NotifyJob {
  userId: string
}

let notifyQueue: Queue<NotifyJob> | undefined
export function getNotifyQueue() {
  return (notifyQueue ??= new Queue<NotifyJob>(NOTIFY_QUEUE, { connection: createRedis() }))
}

/**
 * Planifie un mail de notification dans NOTIFY_DELAY_MS. Tant qu'un envoi est en attente pour cet
 * utilisateur (même jobId), les messages suivants n'en créent pas un autre : ils sont regroupés.
 */
export async function scheduleNewMessagesMail(userId: string) {
  await getNotifyQueue().add('digest', { userId }, { jobId: `digest-${userId}`, delay: NOTIFY_DELAY_MS, removeOnComplete: true, removeOnFail: true })
}
