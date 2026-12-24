// S.H.A.I. Edge Function: assistente AI open source via OpenRouter + RAG sui documenti dello studente.
// Deploy: supabase functions deploy ai-assistant
// Segreti: supabase secrets set OPENROUTER_API_KEY=... OPENROUTER_MODEL=meta-llama/llama-3.1-8b-instruct
// Limiti giornalieri applicati LATqui sul server: Free 30, Premium 200.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const FREE_DAILY_LIMIT = 30
const PREMIUM_DAILY_LIMIT = 200

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...corsHeaders } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method === 'GET') return json({ ok: true, service: 'ai-assistant' })
  if (req.method !== 'POST') return json({ error: 'Metodo non permesso.' }, 405)

  try {
    const auth = req.headers.get('Authorization')
    if (!auth) return json({ error: 'Autenticazione richiesta.' }, 401)

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ error: 'Sessione non valida.' }, 401)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: sub } = await admin
      .from('user_subscriptions').select('status, plan').eq('user_id', user.id).maybeSingle()
    const premium = !!sub && (sub.status === 'active' || sub.status === 'trialing') && sub.plan === 'premium'
    const limit = premium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT

    const today = new Date().toISOString().slice(0, 10)
    const { data: usage } = await admin
      .from('ai_usage').select('count').eq('user_id', user.id).eq('day', today).maybeSingle()
    const used = usage?.count || 0
    if (used >= limit) {
      return json({ error: `Limite giornaliero di richieste AI raggiunto (${limit}). Si azzera domani.` +
        (premium ? '' : ' Con Premium hai fino a 200 richieste al giorno.') }, 429)
    }

    const apiKey = Deno.env.get('OPENROUTER_API_KEY')
    if (!apiKey) return json({ error: 'Backend AI non configurato: manca la chiave OpenRouter sul server.' }, 503)
    const model = Deno.env.get('OPENROUTER_MODEL') || 'meta-llama/llama-3.1-8b-instruct'

    const { messages, document_ids } = await req.json()
    if (!Array.isArray(messages) || !messages.length) return json({ error: 'Messaggi mancanti.' }, 400)

    // RAG: documenti salvati dello studente (specifici o i più recenti)
    let query = admin.from('student_documents').select('id, title, content').eq('user_id', user.id)
    if (Array.isArray(document_ids) && document_ids.length) query = query.in('id', document_ids)
    const { data: docs } = await query.order('created_at', { ascending: false }).limit(5)
    const context = (docs || []).map(d => `--- ${d.title} ---\n${d.content}`).join('\n\n')

    const system = 'Sei Lumen, l\'assistente di studio di S.H.A.I. per studenti. ' +
      'Aiuti a capire gli argomenti con spiegazioni chiare e domande guida: non fornisci mai risposte pronte da copiare per compiti o verifiche. ' +
      'Rispondi in italiano.' +
      (context ? `\n\nEcco i materiali salvati dello studente. Usali come fonte e cita il titolo quando pertinenti:\n${context}` : '')

    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, ...messages.slice(-12).map((m: any) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || '').slice(0, 12000),
        }))],
        temperature: 0.4,
      }),
    })
    if (!r.ok) return json({ error: `Il modello AI non ha risposto (errore ${r.status}). Riprova più tardi.` }, 502)
    const data = await r.json()
    const reply = data.choices?.[0]?.message?.content
    if (!reply) return json({ error: 'Risposta vuota dal modello AI.' }, 502)

    await admin.from('ai_usage').upsert({ user_id: user.id, day: today, count: used + 1 })

    return json({ reply, citations: (docs || []).map(d => ({ doc_id: d.id, title: d.title })) })
  } catch (e) {
    return json({ error: 'Errore interno del backend AI: ' + e.message }, 500)
  }
})
