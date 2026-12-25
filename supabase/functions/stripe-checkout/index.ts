// S.H.A.I. Edge Function: crea una sessione Stripe Checkout per l'abbonamento Premium.
// POST (con token utente) { plan: 'month' | 'year' } → { url } da aprire nel browser.
// Deploy: supabase functions deploy stripe-checkout
// Segreti: supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_PRICE_ID=price_... \
//   STRIPE_PRICE_ID_YEARLY=price_... APP_BASE_URL=https://tuodominio.it

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...corsHeaders } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Metodo non permesso.' }, 405)
  try {
    const auth = req.headers.get('Authorization')
    if (!auth) return json({ error: 'Autenticazione richiesta.' }, 401)
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ error: 'Sessione non valida.' }, 401)

    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeKey) return json({ error: 'Pagamenti non configurati: manca la chiave Stripe.' }, 503)

    const { plan } = await req.json().catch(() => ({}))
    const priceId = plan === 'year'
      ? (Deno.env.get('STRIPE_PRICE_ID_YEARLY') || Deno.env.get('STRIPE_PRICE_ID'))
      : Deno.env.get('STRIPE_PRICE_ID')
    if (!priceId) return json({ error: 'Prezzo Premium non configurato.' }, 503)

    const base = Deno.env.get('APP_BASE_URL') || req.headers.get('origin') || ''
    if (!base) return json({ error: 'APP_BASE_URL non configurato.' }, 503)

    const params = new URLSearchParams({
      mode: 'subscription',
      'items[0][price]': priceId,
      success_url: base + '/?premium=success',
      cancel_url: base + '/?premium=cancel',
      client_reference_id: user.id,
      customer_email: user.email || '',
      'subscription_data[metadata][user_id]': user.id,
      'metadata[user_id]': user.id,
    })

    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    })
    const data = await r.json()
    if (!r.ok) return json({ error: 'Stripe non ha creato la sessione: ' + (data.error?.message || r.status) }, 502)
    return json({ url: data.url })
  } catch (e) {
    return json({ error: 'Errore interno: ' + e.message }, 500)
  }
})
