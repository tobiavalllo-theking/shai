import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'

const supportedLanguages = ['it', 'en', 'fr', 'de', 'es', 'pt']
const appBaseUrl = (Deno.env.get('APP_BASE_URL') || 'https://tobiavalllo-theking.github.io/shai').replace(/\/$/, '')
const logoUrl = Deno.env.get('APP_LOGO_URL') || 'https://tobiavalllo-theking.github.io/shai/assets/shai-logo.webp'
const htmlEscapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => htmlEscapes[c])
const languageCode = (value: unknown) => {
  const code = String(value || '').toLowerCase().split('-')[0]
  return supportedLanguages.includes(code) ? code : 'it'
}
const actionCopy: Record<string, any> = {
  it: {
    signup: { subject: 'Conferma il tuo account S.H.A.I.', title: 'Conferma la tua email', body: 'Grazie per aver creato un account S.H.A.I. Conferma la tua email per completare la registrazione.', cta: 'Conferma account' },
    recovery: { subject: 'Reimposta la password S.H.A.I.', title: 'Reimposta la password', body: 'Abbiamo ricevuto una richiesta di reimpostazione della password. Se non l’hai richiesta, puoi ignorare questa email.', cta: 'Reimposta password' },
    magiclink: { subject: 'Il tuo link di accesso S.H.A.I.', title: 'Accedi a S.H.A.I.', body: 'Usa il link qui sotto per accedere. Il link scade a breve e può essere usato una sola volta.', cta: 'Accedi' },
    email_change: { subject: 'Conferma il tuo nuovo indirizzo email', title: 'Conferma il nuovo indirizzo email', body: 'Conferma {email} come nuovo indirizzo email del tuo account S.H.A.I.', cta: 'Conferma nuovo indirizzo' },
    code: { subject: 'Il tuo codice di verifica S.H.A.I.', title: 'Codice di verifica', body: 'Usa il codice qui sotto per verificare la tua identità. Scade a breve.', cta: '' },
    notification: { subject: 'Notifica da S.H.A.I.', title: 'Notifica account', body: 'Il tuo account S.H.A.I. è stato aggiornato.', cta: '' },
  },
  en: {
    signup: { subject: 'Confirm your S.H.A.I. account', title: 'Confirm your email', body: 'Thanks for creating a S.H.A.I. account. Confirm your email to complete registration.', cta: 'Confirm account' },
    recovery: { subject: 'Reset your S.H.A.I. password', title: 'Reset your password', body: 'We received a password reset request. If you did not request it, you can ignore this email.', cta: 'Reset password' },
    magiclink: { subject: 'Your S.H.A.I. sign-in link', title: 'Sign in to S.H.A.I.', body: 'Use the link below to sign in. The link expires shortly and can be used only once.', cta: 'Sign in' },
    email_change: { subject: 'Confirm your new email address', title: 'Confirm your new email address', body: 'Confirm {email} as the new email address for your S.H.A.I. account.', cta: 'Confirm new address' },
    code: { subject: 'Your S.H.A.I. verification code', title: 'Verification code', body: 'Use the code below to verify your identity. It expires shortly.', cta: '' },
    notification: { subject: 'Notification from S.H.A.I.', title: 'Account notification', body: 'Your S.H.A.I. account has been updated.', cta: '' },
  },
  fr: {
    signup: { subject: 'Confirmez votre compte S.H.A.I.', title: 'Confirmez votre e-mail', body: 'Merci d’avoir créé un compte S.H.A.I. Confirmez votre e-mail pour terminer l’inscription.', cta: 'Confirmer le compte' },
    recovery: { subject: 'Réinitialisez votre mot de passe S.H.A.I.', title: 'Réinitialisez votre mot de passe', body: 'Nous avons reçu une demande de réinitialisation du mot de passe. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.', cta: 'Réinitialiser le mot de passe' },
    magiclink: { subject: 'Votre lien de connexion S.H.A.I.', title: 'Connectez-vous à S.H.A.I.', body: 'Utilisez le lien ci-dessous pour vous connecter. Il expire bientôt et ne peut être utilisé qu’une seule fois.', cta: 'Se connecter' },
    email_change: { subject: 'Confirmez votre nouvelle adresse e-mail', title: 'Confirmez votre nouvelle adresse e-mail', body: 'Confirmez {email} comme nouvelle adresse e-mail de votre compte S.H.A.I.', cta: 'Confirmer la nouvelle adresse' },
    code: { subject: 'Votre code de vérification S.H.A.I.', title: 'Code de vérification', body: 'Utilisez le code ci-dessous pour vérifier votre identité. Il expire bientôt.', cta: '' },
    notification: { subject: 'Notification de S.H.A.I.', title: 'Notification de compte', body: 'Votre compte S.H.A.I. a été mis à jour.', cta: '' },
  },
  de: {
    signup: { subject: 'Bestätige dein S.H.A.I.-Konto', title: 'Bestätige deine E-Mail', body: 'Danke für die Erstellung deines S.H.A.I.-Kontos. Bestätige deine E-Mail, um die Registrierung abzuschließen.', cta: 'Konto bestätigen' },
    recovery: { subject: 'Setze dein S.H.A.I.-Passwort zurück', title: 'Passwort zurücksetzen', body: 'Wir haben eine Anfrage zum Zurücksetzen deines Passworts erhalten. Wenn du sie nicht gestellt hast, ignoriere diese E-Mail.', cta: 'Passwort zurücksetzen' },
    magiclink: { subject: 'Dein S.H.A.I.-Anmeldelink', title: 'Bei S.H.A.I. anmelden', body: 'Verwende den Link unten zur Anmeldung. Er läuft bald ab und kann nur einmal verwendet werden.', cta: 'Anmelden' },
    email_change: { subject: 'Bestätige deine neue E-Mail-Adresse', title: 'Neue E-Mail-Adresse bestätigen', body: 'Bestätige {email} als neue E-Mail-Adresse deines S.H.A.I.-Kontos.', cta: 'Neue Adresse bestätigen' },
    code: { subject: 'Dein S.H.A.I.-Bestätigungscode', title: 'Bestätigungscode', body: 'Verwende den Code unten zur Bestätigung deiner Identität. Er läuft bald ab.', cta: '' },
    notification: { subject: 'Benachrichtigung von S.H.A.I.', title: 'Konto-Benachrichtigung', body: 'Dein S.H.A.I.-Konto wurde aktualisiert.', cta: '' },
  },
  es: {
    signup: { subject: 'Confirma tu cuenta de S.H.A.I.', title: 'Confirma tu correo electrónico', body: 'Gracias por crear una cuenta de S.H.A.I. Confirma tu correo para completar el registro.', cta: 'Confirmar cuenta' },
    recovery: { subject: 'Restablece tu contraseña de S.H.A.I.', title: 'Restablece tu contraseña', body: 'Hemos recibido una solicitud para restablecer la contraseña. Si no la solicitaste, puedes ignorar este correo.', cta: 'Restablecer contraseña' },
    magiclink: { subject: 'Tu enlace de acceso a S.H.A.I.', title: 'Accede a S.H.A.I.', body: 'Usa el enlace de abajo para acceder. Caduca pronto y solo se puede usar una vez.', cta: 'Acceder' },
    email_change: { subject: 'Confirma tu nueva dirección de correo', title: 'Confirma tu nueva dirección de correo', body: 'Confirma {email} como nueva dirección de correo de tu cuenta de S.H.A.I.', cta: 'Confirmar nueva dirección' },
    code: { subject: 'Tu código de verificación de S.H.A.I.', title: 'Código de verificación', body: 'Usa el código de abajo para verificar tu identidad. Caduca pronto.', cta: '' },
    notification: { subject: 'Notificación de S.H.A.I.', title: 'Notificación de cuenta', body: 'Tu cuenta de S.H.A.I. se ha actualizado.', cta: '' },
  },
  pt: {
    signup: { subject: 'Confirma a tua conta S.H.A.I.', title: 'Confirma o teu e-mail', body: 'Obrigado por criares uma conta S.H.A.I. Confirma o teu e-mail para concluires o registo.', cta: 'Confirmar conta' },
    recovery: { subject: 'Redefine a tua palavra-passe S.H.A.I.', title: 'Redefine a palavra-passe', body: 'Recebemos um pedido para redefinir a palavra-passe. Se não fostes tu, podes ignorar este e-mail.', cta: 'Redefinir palavra-passe' },
    magiclink: { subject: 'A tua ligação de acesso S.H.A.I.', title: 'Acede ao S.H.A.I.', body: 'Usa a ligação abaixo para aceder. Expira brevemente e só pode ser usada uma vez.', cta: 'Aceder' },
    email_change: { subject: 'Confirma o teu novo endereço de e-mail', title: 'Confirma o novo endereço de e-mail', body: 'Confirma {email} como novo endereço de e-mail da tua conta S.H.A.I.', cta: 'Confirmar novo endereço' },
    code: { subject: 'O teu código de verificação S.H.A.I.', title: 'Código de verificação', body: 'Usa o código abaixo para verificares a tua identidade. Expira brevemente.', cta: '' },
    notification: { subject: 'Notificação do S.H.A.I.', title: 'Notificação de conta', body: 'A tua conta S.H.A.I. foi atualizada.', cta: '' },
  },
}

function confirmationUrl(supabaseUrl: string, tokenHash: string, action: string, redirectTo: string) {
  const params = new URLSearchParams({ token: tokenHash, type: action, redirect_to: redirectTo || appBaseUrl })
  return `${supabaseUrl}/auth/v1/verify?${params.toString()}`
}

function renderEmail(copy: any, language: string, values: { url?: string, code?: string, email?: string }) {
  const url = values.url || ''
  const code = values.code || ''
  const email = values.email || ''
  const body = copy.body.replace('{email}', () => esc(email))
  const textBody = copy.body.replace('{email}', () => email)
  const button = url && copy.cta ? `<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;padding:13px 22px;background:#3f3fd0;color:#ffffff;border-radius:9px;text-decoration:none;font-weight:bold">${copy.cta}</a></p>` : ''
  const codeBlock = code ? `<p style="font-size:28px;font-weight:bold;letter-spacing:4px;color:#3f3fd0">${esc(code)}</p>` : ''
  const html = `<!doctype html><html lang="${language}"><body style="margin:0;padding:0;background:#f5f7fc;font-family:Arial,sans-serif;color:#172033"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7fc"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e7f3;border-radius:16px"><tr><td style="padding:28px"><img src="${esc(logoUrl)}" alt="S.H.A.I." width="64" height="64" style="display:block;border-radius:14px;margin-bottom:18px"><h1 style="font-size:24px;margin:0 0 18px;color:#3f3fd0">S.H.A.I.</h1><h2 style="font-size:20px;margin:0 0 14px">${copy.title}</h2><p style="font-size:15px;line-height:1.6">${body}</p>${codeBlock}${button}<p style="font-size:13px;line-height:1.5;color:#646b86">S.H.A.I. · Student Helper AI</p></td></tr></table></td></tr></table></body></html>`
  const text = `${copy.title}\n\n${textBody}${code ? `\n\n${code}` : ''}${url && copy.cta ? `\n\n${copy.cta}: ${url}` : ''}`
  return { html, text }
}

async function sendViaResend(to: string, subject: string, html: string, text: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) throw new Error('Missing RESEND_API_KEY')
  const from = Deno.env.get('RESEND_FROM') || 'S.H.A.I. <onboarding@resend.dev>'
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  })
  if (!response.ok) throw new Error(`Resend returned ${response.status}`)
}

async function deliver(event: any, to: string, action: string, token: string, tokenHash: string, language: string) {
  const copyAction = action === 'invite' ? 'signup' : action === 'reauthentication' ? 'code' : action
  const copy = actionCopy[language][copyAction] || actionCopy[language].notification
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  if (!supabaseUrl) throw new Error('Missing SUPABASE_URL')
  const redirectTo = event.email_data.redirect_to || event.email_data.site_url || appBaseUrl
  const safeRedirect = redirectTo === appBaseUrl || redirectTo.startsWith(appBaseUrl + '/') ? redirectTo : appBaseUrl
  const needsLink = ['signup', 'invite', 'recovery', 'magiclink', 'email_change'].includes(action)
  const url = needsLink ? confirmationUrl(supabaseUrl, tokenHash, action, safeRedirect) : ''
  const rendered = renderEmail(copy, language, { url, code: action === 'code' || action === 'reauthentication' ? token : '', email: event.user.new_email || '' })
  await sendViaResend(to, copy.subject, rendered.html, rendered.text)
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const payload = await req.text()
  const secret = (Deno.env.get('SEND_EMAIL_HOOK_SECRET') || '').replace(/^v1,whsec_/, '')
  if (!secret) return new Response(JSON.stringify({ error: 'Missing SEND_EMAIL_HOOK_SECRET' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  let event: any
  try {
    event = new Webhook(secret).verify(payload, Object.fromEntries(req.headers))
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
  }
  try {
    const { user, email_data } = event
    const language = languageCode(user.user_metadata?.language || user.user_metadata?.preferred_language || user.user_metadata?.i18n)
    const action = email_data.email_action_type
    if (action === 'email_change' && email_data.token_new && email_data.token_hash_new) {
      await deliver(event, user.email, action, email_data.token, email_data.token_hash_new, language)
      if (user.new_email) await deliver(event, user.new_email, action, email_data.token_new, email_data.token_hash, language)
    } else {
      const to = user.new_email || user.email
      const token = email_data.token_new || email_data.token
      const tokenHash = email_data.token_hash
      await deliver(event, to, action, token, tokenHash, language)
    }
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Email delivery failed' }), { status: 502, headers: { 'Content-Type': 'application/json' } })
  }
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
})
