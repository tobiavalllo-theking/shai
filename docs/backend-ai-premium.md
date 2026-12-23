# Backend AI, consenso genitore e Premium — guida di attivazione

Questo documento spiega come aktivare le parti di backendcreate per S.H.A.I.:

- **Assistente AI open source (RAG)**: Edge Function `ai-assistant` che chiama un modello Llama/Qwen via **OpenRouter** e cerca nei tuoi appunti salvati.
- **Consenso genitore under-14**: Edge Function `parent-consent` che invia un'email con link di approvazione via **Resend**.
- **Premium a pagamento**: Edge Function `stripe-checkout` + `stripe-webhook` con **Stripe**. Il Premium viene attivato SOLO dal webhook, mai dal client.

L'app (`app/index.html`) è già integrata: con l'account online la chat usa il backend AI (se non raggiungibile, torna al motore locale), gli appunti incollati vengono salvati per la ricerca, e in "Free e Premium" compare il pulsante di abbonamento.

> **Sicurezza**: la `service_role` key di Supabase resta SOLO nei segreti delle Edge Function. Non va mai nella app. La chiave `sb_publishable_...` nell'app è pubblica per progettazione e la sicurezza è affidata alle policy RLS.

## Passo 1 — Database

Su Supabase → **SQL Editor** → *New query*, incolla ed esegui il contenuto di `supabase/backend.sql`.
Crea le tabelle `parent_consents`, `user_subscriptions`, `ai_usage`, `student_documents` con RLS.

## Passo 2 — Account ai provider (tuoi)

1. **OpenRouter** (openrouter.ai): crea un account e una API key. Scegli un modello open source, es. `meta-llama/llama-3.1-8b-instruct`.
2. **Resend** (resend.com): crea un account e una API key. Per iniziare puoi usare il mittente di test `onboarding@resend.dev`; in produzione verifica il tuo dominio.
3. **Stripe** (dashboard.stripe.com, modalità **Test**): crea un prodotto "S.H.A.I. Premium" con prezzo ricorrente 2,99 €/mese (e facoltativo 24,99 €/anno) e copia i `price_...` ID.

## Passo 3 — Supabase CLI e deploy

```bash
npm install -g supabase
supabase login
supabase link --project-ref mycfbuhhgkmwpjwcolfj
```

Imposta i segreti (sostituisci i valori finti con i tuoi):

```bash
supabase secrets set OPENROUTER_API_KEY=pk_or_... OPENROUTER_MODEL=meta-llama/llama-3.1-8b-instruct
supabase secrets set RESEND_API_KEY=re_... RESEND_FROM="S.H.A.I. <info@tuodominio.it>"
supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_PRICE_ID=price_... STRIPE_PRICE_ID_YEARLY=price_...
supabase secrets set APP_BASE_URL=https://tuodominio.it
```

Deploy delle Edge Function:

```bash
supabase functions deploy ai-assistant
supabase functions deploy parent-consent
supabase functions deploy stripe-checkout
supabase functions deploy stripe-webhook
```

## Passo 4 — Webhook Stripe

In.test locale con la Stripe CLI:

```bash
stripe listen --forward-to https://mycfbuhhgkmwpjwcolfj.supabase.co/functions/v1/stripe-webhook
```

Copia il segreto `whsec_...` mostrato e imponilo:

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
supabase secrets set STRIPE_SECRET_KEY=sk_test_...
```

In produzione registra lo stesso endpoint come webhook nella dashboard Stripe e usa le chiavi live.

## Passo 5 — Prova

1. Apri l'app, accedi con l'account online.
2. Nella chat scrivi un argomento: Lumen risponde con il modello AI (se la function non è deployata o la chiave manca, vedi un avviso e usi il motore locale).
3. Profilo → Stato dei servizi: "Assistente AI (open source)" e "Materiali e RAG".resultano Collegato con sessione online.
4. "Free e Premium" → **Passa a Premium**: si apre il checkout Stripe di test (usa la carta di test `4242 4242 4242 4242`). Dopo il pagamento il webhook attiva il Premium: limite AI Portao a 200/giorno.

## Limiti AI applicati dal server

- **Free**: 30 richieste AI al giorno (contatore in `ai_usage`, non modificabile dal client).
- **Premium attivo**: 200 richieste AI al giorno.

## Consenso genitore under-14 — flusso attivo

Modello scelto (ispirato a Google/Roblox/Discord, adattato ai nostri mezzi): **accesso online condizionato all'approvazione del genitore**.

1. Lo studente sotto i 14 anni (1/2/3 media) può registrarsi online come prima; l'account viene creato con `age_band: under14`.
2. Al primo accesso online, se non risulta un consenso `approved`, l'app blocca l'accesso e chiede l'**email di un genitore**.
3. L'app chiama la Edge Function `parent-consent`, che registra la richiesta in `parent_consents` e invia via Resend un'email con link di approvazione.
4. Il genitore apre il link, inserisce **nome e cognome** e conferma: il consenso viene registrato con nome e data (audit). Il link non approva con un semplice clic.
5. Dopo l'approvazione, lo studente puo fare di nuovo login e usare tutto l'account online. Finché il consenso manca, puo usare il **profilo locale** (nessun dato inviato).

Note:
- La verifica si basa sul possesso dell'email del genitore: per usi ad alto rischio servirebbe una verifica d'identità più forte (carta/account del genitore, come fa Google). I testi legali restano **bozze da far verificare da un legale**.
- Se la Edge Function `parent-consent` non è deployata, per prudenza l'accesso online under-14 resta bloccato (default negar).
