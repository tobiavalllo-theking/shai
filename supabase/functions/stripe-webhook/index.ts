// S.H.A.I. Edge Function: webhook Stripe che attiva/disattiva il Premium sul server.
// È L'UNICO modo in cui user_subscriptions viene scritta: il client non può auto-activare Premium.
// Deploy: supabase functions deploy stripe-webhook
// Segreti: supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_...
// Stripe CLI per test locale/inoltro:
//   stripe listen --forward-to https://<project>.supabase.co/functions/v1/stripe-webhook

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function validSignature(secret: string, signatureHeader: string, body: string): Promise<boolean> {
  const parts = Object.fromEntries(signatureHeader.split(',').map(p => p.split('=')))
  const t = parts.t, v1 = parts.v1
  if (!t || !v1) return false
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`${t}.${body}`))
  const hex = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('')
  return hex === v1
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Metodo non permesso.' }, 405)
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
  if (!secret || !stripeKey) return json({ error: 'Webhook non configurato.' }, 503)

  const body = await req.text()
  const signature = req.headers.get('stripe-signature') || ''
  if (!await validSignature(secret, signature, body)) return json({ error: 'Firma webhook non valida.' }, 400)

  const event = JSON.parse(body)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const obj = event.data?.object || {}

  try {
    if (event.type.startsWith('customer.subscription.')) {
      const userId = obj.metadata?.user_id
      if (!userId) return json({ received: true }) // subscription non legata a un utente S.H.A.I.
      const active = obj.status === 'active' || obj.status === 'trialing'
      const periodEnd = obj.current_period_end || obj.items?.data?.[0]?.current_period_end
      const { error } = await admin.from('user_subscriptions').upsert({
        user_id: userId,
        stripe_customer_id: obj.customer,
        stripe_subscription_id: obj.id,
        status: obj.status,
        plan: active ? 'premium' : 'free',
        current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      if (error) return json({ error: error.message }, 500)
    }
    if (event.type === 'checkout.session.completed' && obj.client_reference_id && !obj.subscription) {
      // sessione one-time senza subscription: niente Premium
    }
  } catch (e) {
    return json({ error: 'Errore interna: ' + e.message }, 500)
  }
  return json({ received: true })
})
