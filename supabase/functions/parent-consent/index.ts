// S.H.A.I. Edge Function: consenso genitore per utenti under-14.
// POST (con token utente) { parent_email } → crea la richiesta e invia l'email al genitore via Resend.
// GET ?action=approve&token=... → il genitore approva dal link nell'email (pagina HTML pública).
// GET (con token utente) → elenco dei consensi richiesti.
// Deploy: supabase functions deploy parent-consent
// Segreti: supabase secrets set RESEND_API_KEY=... RESEND_FROM="S.H.A.I. <info@tuodominio.it>"

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const page = (title: string, text: string) => new Response(
  `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
   <title>${title}</title><body style="font-family:system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;color:#1c2533">
   <h1>${title}</h1><p>${text}</p><p><a href="/" style="color:#2563eb">Torna a S.H.A.I.</a></p></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } })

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
        <p>Essendo sotto i 14 anni, per law serve il suo consenso al trattamento dei dati. Pu approvare qui:</p>
        <p><a href="${approveUrl}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;border-radius:8px;text-decoration:none">Approvo il consenso genitore</a></p>
        <p>Se non sei lei/lui a fare questa richiesta, ignori questa email: nessun dato verrà trattato come consensus.</p>`,
    }),
  })
  if (!r.ok) throw new Error('Invio email Resend non riuscito: ' + r.status)
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  // Approvazione dal link email (pubblico, token segrete)
  if (req.method === 'GET' && url.searchParams.get('action') === 'approve') {
    const token = url.searchParams.get('token') || ''
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: consent } = await admin.from('parent_consents').select('*').eq('token', token).maybeSingle()
    if (!consent) return page('Link non valido', 'Questo link di consenso non è valido o è già stato utilizzato.')
    if (consent.status === 'approved') return page('Consenso già registrato', 'Il consenso genitore per questo account era già stato approvato.')
    const { error } = await admin.from('parent_consents')
      .update({ status: 'approved', approved_at: new Date().toISOString() }).eq('id', consent.id)
    if (error) return page('Errore', 'Non è stato possibile registrare il consenso. Riprova più tardi.')
    return page('Consenso registrato', 'Grazie: il consenso genitore è stato registrato. Ora l\'account online del minore può essere utilizzato. Puoi chiudere questa pagina.'))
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
    const approveUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/parent-consent?action=approve&token=${consent.token}`
    try {
      await sendParentEmail(email, approveUrl, String(child_name || user.user_metadata?.name || ''))
    } catch (e) {
      return json({ error: e.message }, 502)
    }
    return json({ ok: true, message: 'Email di consenso inviata al genitore.' })
  }

  return json({ error: 'Metodo non permesso.' }, 405)
})
