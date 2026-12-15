import nodemailer from 'nodemailer'

/**
 * Wrapper de envio de email - usa nodemailer por SMTP (SMTP_HOST/PORT/USER/PASS).
 * sendEmail(to, subject, html, opts?) - opts permite cc, replyTo y adjuntos
 * (base64 o Buffer). La firma de 3 argumentos sigue funcionando igual.
 */

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
})

export interface EmailAttachment {
  name: string
  /** base64 (string) o Buffer */
  content: string | Buffer
  contentType?: string
}

export interface SendEmailOpts {
  cc?: string | string[]
  replyTo?: string
  attachments?: EmailAttachment[]
  /** Encabezados extra (p. ej. In-Reply-To / References para hilos). */
  headers?: Record<string, string>
}

export async function sendEmail(
  to: string | string[],
  subject: string,
  html: string,
  opts: SendEmailOpts = {},
) {
  const cc = opts.cc ? (Array.isArray(opts.cc) ? opts.cc : [opts.cc]) : []
  return transporter.sendMail({
    from: process.env.SMTP_FROM || 'TP Logistics <import@tplogist.com>',
    to,
    subject,
    html,
    ...(cc.length ? { cc } : {}),
    ...(opts.replyTo ? { replyTo: opts.replyTo } : {}),
    ...(opts.headers && Object.keys(opts.headers).length ? { headers: opts.headers } : {}),
    ...(opts.attachments && opts.attachments.length
      ? {
          attachments: opts.attachments.map((a) =>
            typeof a.content === 'string'
              ? { filename: a.name, content: a.content, encoding: 'base64', contentType: a.contentType }
              : { filename: a.name, content: a.content, contentType: a.contentType },
          ),
        }
      : {}),
  })
}
