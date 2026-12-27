// S.H.A.I. Edge Function: consenso genitore per utenti under-14.
// POST (con token utente) { parent_email, language, child_name } → crea la richiesta e invia l'email al genitore via Resend.
// GET ?action=approve&token=... → reindirizza alla pagina statica di approvazione.
// GET ?action=status&token=... → verifica JSON del link di consenso.
// POST ?action=approve → registra il consenso e restituisce JSON.
// GET (con token utente) → elenco dei consensi richiesti.
// Deploy: supabase functions deploy parent-consent
// Segreti: supabase secrets set RESEND_API_KEY=... RESEND_FROM="S.H.A.I. <info@tuodominio.it>"

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...corsHeaders } })
const appBaseUrl = (Deno.env.get('APP_BASE_URL') || 'https://tobiavalllo-theking.github.io/shai').replace(/\/$/, '')
const logoUrl = Deno.env.get('APP_LOGO_URL') || 'https://tobiavalllo-theking.github.io/shai/assets/shai-logo.webp'
const supportedLanguages = ['it', 'en', 'fr', 'de', 'es', 'pt']
const consentTtlMs = 7 * 24 * 60 * 60 * 1000
const rateWindowMs = 60 * 60 * 1000
const rateLimit = 3
const htmlEscapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => htmlEscapes[c])
const languageCode = (value: unknown) => {
  const code = String(value || '').toLowerCase().split('-')[0]
  return supportedLanguages.includes(code) ? code : 'it'
}

const emailCopy: Record<string, any> = {
  it: {
    subject: 'Richiesta di consenso genitore per S.H.A.I.',
    greeting: 'Gentile genitore/tutore,',
    child: 'Il suo figlio/figlia',
    intro: '{name} ha creato un account online su S.H.A.I., un’app di supporto allo studio per studenti.',
    body: 'Essendo sotto i 14 anni, per legge serve il suo consenso al trattamento dei dati.',
    cta: 'Approvo il consenso genitore',
    footer: 'Se non sei lei/lui a fare questa richiesta, ignori questa email: nessun dato verrà trattato come consenso.',
  },
  en: {
    subject: 'Parental consent request for S.H.A.I.',
    greeting: 'Dear parent/guardian,',
    child: 'Your child',
    intro: '{name} created an online account on S.H.A.I., a study support app for students.',
    body: 'Because the student is under 14, consent to the processing of their data is required by law.',
    cta: 'I approve parental consent',
    footer: 'If you did not make this request, please ignore this email: no data will be treated as consent.',
  },
  fr: {
    subject: 'Demande de consentement parental pour S.H.A.I.',
    greeting: 'Cher parent/tuteur,',
    child: 'Votre enfant',
    intro: '{name} a créé un compte en ligne sur S.H.A.I., une application d’aide aux études pour les élèves.',
    body: 'L’élève ayant moins de 14 ans, le consentement au traitement de ses données est requis par la loi.',
    cta: 'J’accepte le consentement parental',
    footer: 'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : aucune donnée ne sera traitée comme un consentement.',
  },
  de: {
    subject: 'Elternzustimmung für S.H.A.I. angefordert',
    greeting: 'Sehr geehrte Eltern/Vormund,',
    child: 'Ihr Kind',
    intro: '{name} hat ein Online-Konto auf S.H.A.I. erstellt, einer App zur Studienunterstützung für Schüler.',
    body: 'Da das Kind unter 14 Jahre alt ist, ist seine Zustimmung zur Datenverarbeitung gesetzlich erforderlich.',
    cta: 'Ich stimme der Elternzustimmung zu',
    footer: 'Wenn Sie diese Anfrage nicht gestellt haben, ignorieren Sie diese E-Mail: Es werden keine Daten als Zustimmung behandelt.',
  },
  es: {
    subject: 'Solicitud de consentimiento parental para S.H.A.I.',
    greeting: 'Estimado padre/madre o tutor:',
    child: 'Su hijo/a',
    intro: '{name} ha creado una cuenta en línea en S.H.A.I., una aplicación de apoyo al estudio para estudiantes.',
    body: 'Al ser menor de 14 años, se requiere su consentimiento para el tratamiento de los datos.',
    cta: 'Acepto el consentimiento parental',
    footer: 'Si usted no realizó esta solicitud, ignore este correo: ningún dato se tratará como consentimiento.',
  },
  pt: {
    subject: 'Pedido de consentimento dos pais para S.H.A.I.',
    greeting: 'Caro pai/mãe ou tutor,',
    child: 'O seu filho/a',
    intro: '{name} criou uma conta online no S.H.A.I., uma aplicação de apoio ao estudo para estudantes.',
    body: 'Por ser menor de 14 anos, é legalmente necessário o consentimento para o tratamento dos dados.',
    cta: 'Aceito o consentimento dos pais',
    footer: 'Se não foi você a fazer este pedido, ignore este e-mail: nenhum dado será tratado como consentimento.',
  },
}

async function sendParentEmail(to: string, approveUrl: string, childName: string, language: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) throw new Error('Manca il segreto RESEND_API_KEY')
  const from = Deno.env.get('RESEND_FROM') || 'S.H.A.I. <onboarding@resend.dev>'
  const copy = emailCopy[language] || emailCopy.it
  const displayName = childName || copy.child
  const htmlName = esc(displayName)
  const html = `<!doctype html><html lang="${language}"><body style="margin:0;padding:0;background:#f5f7fc;font-family:Arial,sans-serif;color:#172033">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7fc"><tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e7f3;border-radius:16px"><tr><td style="padding:28px">
    <img src="${esc(logoUrl)}" alt="S.H.A.I." width="64" height="64" style="display:block;border-radius:14px;margin-bottom:18px">
    <h1 style="font-size:24px;margin:0 0 18px;color:#3f3fd0">S.H.A.I.</h1>
    <p style="font-size:16px;line-height:1.5">${copy.greeting}</p>
    <p style="font-size:15px;line-height:1.6">${copy.intro.replace('{name}', () => htmlName)}</p>
    <p style="font-size:15px;line-height:1.6">${copy.body}</p>
    <p style="margin:24px 0"><a href="${esc(approveUrl)}" style="display:inline-block;padding:13px 22px;background:#3f3fd0;color:#ffffff;border-radius:9px;text-decoration:none;font-weight:bold">${copy.cta}</a></p>
    <p style="font-size:13px;line-height:1.5;color:#646b86">${copy.footer}</p>
    </td></tr></table></td></tr></table></body></html>`
  const text = `${copy.greeting}\n\n${copy.intro.replace('{name}', () => displayName)}\n\n${copy.body}\n\n${copy.cta}: ${approveUrl}\n\n${copy.footer}`
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject: copy.subject, html, text }),
  })
  if (!r.ok) throw new Error('Invio email Resend non riuscito: ' + r.status)
}

const approvalCopy: Record<string, any> = {
  it: { invalid: 'Link non valido.', invalidOrExpired: 'Link non valido o scaduto.', revoked: 'Link non valido o revocato.', name: 'Inserisci un nome valido (massimo 120 caratteri).', updateError: 'Non è stato possibile registrare il consenso. Riprova più tardi.', alreadyApproved: 'Il consenso genitore era già stato approvato.', success: 'Consenso genitore registrato con data e ora. Ora l\'account online del minore può essere utilizzato. Puoi chiudere questa pagina.' },
  en: { invalid: 'Invalid link.', invalidOrExpired: 'Invalid or expired link.', revoked: 'Invalid or revoked link.', name: 'Enter a valid name (maximum 120 characters).', updateError: 'The consent could not be saved. Please try again.', alreadyApproved: 'Parental consent was already approved.', success: 'Parental consent registered with date and time. The minor\'s online account can now be used. You can close this page.' },
  fr: { invalid: 'Lien non valide.', invalidOrExpired: 'Lien non valide ou expiré.', revoked: 'Lien non valide ou révoqué.', name: 'Saisissez un nom valide (120 caractères maximum).', updateError: 'Le consentement n’a pas pu être enregistré. Réessayez.', alreadyApproved: 'Le consentement parental était déjà approuvé.', success: 'Consentement parental enregistré avec date et heure. Le compte en ligne du mineur peut maintenant être utilisé. Vous pouvez fermer cette page.' },
  de: { invalid: 'Ungültiger Link.', invalidOrExpired: 'Ungültiger oder abgelaufener Link.', revoked: 'Ungültiger oder widerrufener Link.', name: 'Gib einen gültigen Namen ein (maximal 120 Zeichen).', updateError: 'Die Zustimmung konnte nicht gespeichert werden. Versuch es erneut.', alreadyApproved: 'Die Elternzustimmung war bereits genehmigt.', success: 'Elternzustimmung mit Datum und Uhrzeit registriert. Das Online-Konto des Minderjährigen kann jetzt verwendet werden. Du kannst diese Seite schließen.' },
  es: { invalid: 'Enlace no válido.', invalidOrExpired: 'Enlace no válido o caducado.', revoked: 'Enlace no válido o revocado.', name: 'Introduce un nombre válido (máximo 120 caracteres).', updateError: 'No se pudo registrar el consentimiento. Inténtalo de nuevo.', alreadyApproved: 'El consentimiento parental ya estaba aprobado.', success: 'Consentimiento parental registrado con fecha y hora. Ya se puede usar la cuenta en línea del menor. Puedes cerrar esta página.' },
  pt: { invalid: 'Ligação inválida.', invalidOrExpired: 'Ligação inválida ou expirada.', revoked: 'Ligação inválida ou revogada.', name: 'Introduza um nome válido (máximo 120 caracteres).', updateError: 'Não foi possível registar o consentimento. Tente novamente.', alreadyApproved: 'O consentimento dos pais já estava aprovado.', success: 'Consentimento dos pais registado com data e hora. A conta online do menor já pode ser utilizada. Pode fechar esta página.' },
}

const isExpired = (consent: any) => consent.status === 'pending' && consent.created_at &&
  Date.now() - new Date(consent.created_at).getTime() > consentTtlMs

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const url = new URL(req.url)
  const action = url.searchParams.get('action')

  if (action === 'approve' || action === 'status') {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = url.searchParams.get('token') || ''
    const approvalLanguage = languageCode(url.searchParams.get('lang'))
    const approvalText = approvalCopy[approvalLanguage]

    if (action === 'status') {
      if (req.method !== 'GET') return json({ error: 'Metodo non permesso.' }, 405)
      const { data: consent, error } = await admin.from('parent_consents').select('status, created_at').eq('token', token).maybeSingle()
      if (error) return json({ error: approvalText.invalid }, 400)
      if (!consent) return json({ error: approvalText.invalid }, 404)
      return json({ status: isExpired(consent) ? 'expired' : consent.status })
    }

    if (req.method === 'GET') {
      return Response.redirect(`${appBaseUrl}/consent.html?token=${encodeURIComponent(token)}&lang=${approvalLanguage}`, 302)
    }

    if (req.method === 'POST') {
      const params = new URLSearchParams(await req.text())
      const postText = approvalCopy[languageCode(params.get('lang') || approvalLanguage)]
      const approvalToken = params.get('token') || token
      const parentName = (params.get('parent_name') || '').trim()
      if (!approvalToken) return json({ error: postText.invalid }, 400)
      if (!parentName || parentName.length > 120) return json({ error: postText.name }, 400)
      const { data: consent, error: lookupError } = await admin.from('parent_consents').select('id, status, created_at').eq('token', approvalToken).maybeSingle()
      if (lookupError || !consent || isExpired(consent)) return json({ error: postText.invalidOrExpired }, 400)
      if (consent.status === 'approved') return json({ ok: true, message: postText.alreadyApproved })
      if (consent.status !== 'pending') return json({ error: postText.revoked }, 400)
      const { error } = await admin.from('parent_consents')
        .update({ status: 'approved', parent_name: parentName, approved_at: new Date().toISOString() }).eq('id', consent.id)
      if (error) return json({ error: postText.updateError }, 500)
      return json({ ok: true, message: postText.success })
    }

    return json({ error: 'Metodo non permesso.' }, 405)
  }

  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'Autenticazione richiesta.' }, 401)
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Sessione non valida.' }, 401)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  if (req.method === 'GET') {
    const { data } = await admin.from('parent_consents').select('id, parent_email, status, created_at, approved_at')
      .eq('user_id', user.id).order('created_at', { ascending: false })
    return json({ consents: data || [] })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => ({}))
    const email = String(body.parent_email || '').trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Email del genitore non valida.' }, 400)
    const language = languageCode(body.language || user.user_metadata?.language || user.user_metadata?.preferred_language)
    const childName = String(body.child_name || user.user_metadata?.name || '').trim().slice(0, 120)
    const since = new Date(Date.now() - rateWindowMs).toISOString()
    const { data: recent, error: recentError } = await admin.from('parent_consents').select('id')
      .eq('user_id', user.id).gte('created_at', since).limit(rateLimit)
    if (recentError) return json({ error: 'Non è stato possibile verificare le richieste recenti.' }, 500)
    if ((recent || []).length >= rateLimit) return json({ error: 'Limite di invii raggiunto. Riprova tra un\'ora.' }, 429)
    const { data: consent, error } = await admin.from('parent_consents')
      .insert({ user_id: user.id, parent_email: email, language }).select('token').single()
    if (error) return json({ error: 'Non è stato possibile creare la richiesta: ' + error.message }, 500)
    const approveUrl = `${appBaseUrl}/consent.html?token=${encodeURIComponent(String(consent.token))}&lang=${language}`
    try {
      await sendParentEmail(email, approveUrl, childName, language)
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Invio email non riuscito.' }, 502)
    }
    return json({ ok: true, message: 'Email di consenso inviata al genitore.' })
  }

  return json({ error: 'Metodo non permesso.' }, 405)
})
