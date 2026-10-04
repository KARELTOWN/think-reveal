import { Worker } from 'bullmq'
import nodemailer from 'nodemailer'
import { MAIL_QUEUE, createRedis, type MailJob } from '../server/queue/mail'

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

worker.on('completed', (job) => console.log(`[mail] envoyé (${job.id})`))
worker.on('failed', (job, err) =>
  console.error(`[mail] échec tentative ${job?.attemptsMade}/${job?.opts.attempts} (${job?.id}) : ${err.message}`),
)

const stop = async () => {
  await worker.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('[mail] worker démarré')
