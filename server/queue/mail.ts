import { Queue } from 'bullmq'
import IORedis from 'ioredis'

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
  return new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null })
}

let queue: Queue<MailJob> | undefined
export function getMailQueue() {
  return (queue ??= new Queue<MailJob>(MAIL_QUEUE, { connection: createRedis() }))
}

export async function enqueueMail(job: MailJob) {
  await getMailQueue().add('send', job, mailJobOptions)
}
