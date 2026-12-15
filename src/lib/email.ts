import nodemailer from 'nodemailer'

/**
 * Wrapper de envio de email. Con BREVO_API_KEY envía por la API HTTP de Brevo
 * (el droplet de DigitalOcean bloquea los puertos SMTP 25/465/587); sin ella,
 * nodemailer por SMTP (SMTP_HOST/PORT/USER/PASS).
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
  if (process.env.BREVO_API_KEY) return sendBrevo(to, subject, html, cc, opts)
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

/** "Nombre <correo>" → { name, email } */
function remitente() {
  const raw = process.env.SMTP_FROM || 'TP Logistics <import@tplogist.com>'
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)
  return m ? { name: m[1].trim() || 'TP Logistics', email: m[2].trim() } : { name: 'TP Logistics', email: raw.trim() }
}

async function sendBrevo(to: string | string[], subject: string, html: string, cc: string[], opts: SendEmailOpts) {
  const lista = (v: string[]) => v.map(email => ({ email }))
  const payload: Record<string, unknown> = {
    sender: remitente(),
    to: lista(Array.isArray(to) ? to : [to]),
    subject,
    htmlContent: html,
  }
  if (cc.length) payload.cc = lista(cc)
  if (opts.replyTo) payload.replyTo = { email: opts.replyTo }
  if (opts.headers && Object.keys(opts.headers).length) payload.headers = opts.headers
  if (opts.attachments && opts.attachments.length) {
    payload.attachment = opts.attachments.map(a => ({
      name: a.name,
      content: typeof a.content === 'string' ? a.content : a.content.toString('base64'),
    }))
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': process.env.BREVO_API_KEY! },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res.json() as Promise<{ messageId?: string }>
}
