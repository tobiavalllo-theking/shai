// S.H.A.I. Edge Function: consenso genitore per utenti under-14.
// POST (con token utente) { parent_email } → crea la richiesta e invia l'email al genitore via Resend.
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

async function sendParentEmail(to: string, approveUrl: string, childName: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) throw new Error('Manca il segreto RESEND_API_KEY')
  const from = Deno.env.get('RESEND_FROM') || 'S.H.A.I. <onboarding@resend.dev>'
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to: [to],
      subject: 'Richiesta di consenso genitore per S.H.A.I.',
      html: `<p>Gentile genitore/tutore,</p>
        <p>${childName || 'Il suo figlio/figlia'} ha creato un account online su <b>S.H.A.I.</b>, un'app di supporto allo studio per studenti.</p>
        <p>Essendo sotto i 14 anni, per legge serve il suo consenso al trattamento dei dati. Può approvare qui:</p>
        <p><a href="${approveUrl}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;border-radius:8px;text-decoration:none">Approvo il consenso genitore</a></p>
        <p>Se non sei lei/lui a fare questa richiesta, ignori questa email: nessun dato verrà trattato come consenso.</p>`,
    }),
  })
  if (!r.ok) throw new Error('Invio email Resend non riuscito: ' + r.status)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const url = new URL(req.url)
  const action = url.searchParams.get('action')

  if (action === 'approve' || action === 'status') {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = url.searchParams.get('token') || ''

    if (action === 'status') {
      if (req.method !== 'GET') return json({ error: 'Metodo non permesso.' }, 405)
      const { data: consent, error } = await admin.from('parent_consents').select('status').eq('token', token).maybeSingle()
      if (error) return json({ error: 'Link non valido.' }, 400)
      if (!consent) return json({ error: 'Link non valido.' }, 404)
      return json({ status: consent.status })
    }

    if (req.method === 'GET') {
      return Response.redirect(`${appBaseUrl}/consent.html?token=${encodeURIComponent(token)}`, 302)
    }

    if (req.method === 'POST') {
      const params = new URLSearchParams(await req.text())
      const approvalToken = params.get('token') || token
      const parentName = (params.get('parent_name') || '').trim()
      if (!approvalToken) return json({ error: 'Link non valido.' }, 400)
      if (!parentName || parentName.length > 120) return json({ error: 'Inserisci un nome valido (massimo 120 caratteri).' }, 400)
      const { data: consent, error: lookupError } = await admin.from('parent_consents').select('id, status').eq('token', approvalToken).maybeSingle()
      if (lookupError || !consent) return json({ error: 'Link non valido.' }, 400)
      if (consent.status === 'approved') return json({ ok: true, message: 'Il consenso genitore era già stato approvato.' })
      if (consent.status !== 'pending') return json({ error: 'Link non valido o revocado.' }, 400)
      const { error } = await admin.from('parent_consents')
        .update({ status: 'approved', parent_name: parentName, approved_at: new Date().toISOString() }).eq('id', consent.id)
      if (error) return json({ error: 'Non è stato possibile registrare il consenso. Riprova più tardi.' }, 500)
      return json({ ok: true, message: 'Consenso genitore registrato con data e ora. Ora l\'account online del minore può essere utilizzato. Puoi chiudere questa pagina.' })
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
    const { parent_email, child_name } = await req.json()
    const email = String(parent_email || '').trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Email del genitore non valida.' }, 400)
    const { data: consent, error } = await admin.from('parent_consents')
      .insert({ user_id: user.id, parent_email: email }).select('token').single()
    if (error) return json({ error: 'Non è stato possibile creare la richiesta: ' + error.message }, 500)
    const approveUrl = `${appBaseUrl}/consent.html?token=${encodeURIComponent(String(consent.token))}`
    try {
      await sendParentEmail(email, approveUrl, String(child_name || user.user_metadata?.name || ''))
    } catch (e) {
      return json({ error: e.message }, 502)
    }
    return json({ ok: true, message: 'Email di consenso inviata al genitore.' })
  }

  return json({ error: 'Metodo non permesso.' }, 405)
})
