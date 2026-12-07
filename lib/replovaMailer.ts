import 'server-only'
import nodemailer from 'nodemailer'

export function replovaMailSettings() {
  const host = process.env.ZOHO_SMTP_HOST?.trim() || 'smtppro.zoho.com'
  const port = Number(process.env.ZOHO_SMTP_PORT || 465)
  const username = process.env.ZOHO_SMTP_USER?.trim()
  return { host, port, secure: port === 465, username, minVersion: 'TLSv1.2' as const }
}

export function replovaMailer() {
  const { host, port, secure, username: user, minVersion } = replovaMailSettings()
  const pass = process.env.ZOHO_SMTP_PASSWORD
  const from = process.env.DEMO_FROM_EMAIL?.trim() || user
  if (!user || !pass || !from || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) return null
  const transport = nodemailer.createTransport({
    host, port, secure, auth: { user, pass },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    tls: { minVersion },
  })
  return { from, transport }
}

export function acceptedByMailer(recipients: unknown[], email: string) {
  return recipients.some(recipient => {
    const address = typeof recipient === 'string' ? recipient :
      recipient && typeof recipient === 'object' && 'address' in recipient ? String(recipient.address) : ''
    return address.trim().toLowerCase() === email.toLowerCase()
  })
}

export function smtpFailure(error: unknown) {
  const failure = error as { code?: unknown; command?: unknown; responseCode?: unknown; response?: unknown } | null
  const reply = typeof failure?.response === 'string' ? failure.response : ''
  const token = (value: unknown) => typeof value === 'string' && /^[A-Z][A-Z0-9 _-]{0,23}$/.test(value) ? value : undefined
  const reason = /access restricted|client access.{0,40}disabled|smtp.{0,40}disabled/i.test(reply) ? 'access-restricted' :
    /app(?:lication)?[- ]specific password|app password/i.test(reply) ? 'app-password-required' :
      /invalid credentials|authentication failed|invalid login/i.test(reply) ? 'credentials-rejected' : undefined
  return {
    code: token(failure?.code),
    command: token(failure?.command),
    responseCode: typeof failure?.responseCode === 'number' && Number.isInteger(failure.responseCode) &&
      failure.responseCode >= 400 && failure.responseCode <= 599 ? failure.responseCode : undefined,
    enhancedStatus: reply.match(/^\d{3}[ -](\d\.\d{1,3}\.\d{1,3})/)?.[1],
    reason,
  }
}
