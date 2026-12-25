# Backend: consenso genitore e Premium — guida di attivazione

Stato attuale delle funzioni di S.H.A.I.:

- **Assistente AI (Lumen)**: motore **locale a regole**, attivo sul dispositivo. Non serve cloud né chiavi AI. (Il codice di un'eventuale AI in cloud è presente in `supabase/functions/ai-assistant/`, ma **non è in uso**: per attivarlo servirà una API key di un provider AI, da concordare.)
- **Consenso genitore under-14**: Edge Function `parent-consent` + email **Resend**.
- **Premium a pagamento**: Edge Function `stripe-checkout` + `stripe-webhook` con **Stripe**. Il Premium si attiva SOLO dal webhook, mai dal client.
- **Cancellazione account online**: RPC `delete_own_account` (script SQL).

> **Sicurezza**: la `service_role` key di Supabase resta SOLO nei segreti delle Edge Function, mai nell'app. Le API key dei provider (Resend, Stripe) vanno impostate come segreti Supabase, non nella app.

## Passo 1 — Database

Su Supabase → **SQL Editor** → *New query*, esegui:

1. Il contenuto di `supabase/backend.sql` (tabelle consensi, subscription, usage, documenti).
2. Il contenuto di `supabase/delete-account.sql` (cancellazione account).
3. `supabase/social-mvp.sql` solo se serve anche per i gruppi (permessi RLS).

## Passo 2 — Account provider (tuoi)

1. **Resend** (resend.com): account → API key.
2. **Stripe** (dashboard.stripe.com, modalità **Test**): secret key `sk_test_...` e, dopo aver creato il prodotto "Premium" 2,99 €/mese, l'ID `price_...`.

## Passo 3 — Supabase CLI, segreti e deploy

```bash
npm install -g supabase
supabase login
supabase link --project-ref mycfbuhhgkmwpjwcolfj
```

Segreti (con le tue chiavi):

```bash
supabase secrets set RESEND_API_KEY=re_...
supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_PRICE_ID=price_...
supabase secrets set APP_BASE_URL=https://tobiavalllo-theking.github.io/shai
```

Deploy delle funzioni necessarie (NIENTE ai-assistant, non in uso):

```bash
supabase functions deploy parent-consent
supabase functions deploy stripe-checkout
supabase functions deploy stripe-webhook
```

## Passo 4 — Webhook Stripe (da dashboard)

Stripe dashboard (Test) → **Developers → Webhooks → Add endpoint**:

- URL: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`
- Eventi: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.

Copia lo **Signing secret** (`whsec_...`) e:

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
```

## Passo 5 — Prova

1. **Lumen (locale)**: apri la chat, anche da account online: risponde il motore locale, senza chiamate AI esterne.
2. **Premium**: "Free e Premium" → *Passa a Premium* → checkout Stripe test con carta `4242 4242 4242 4242`. Il webhook attiva il Premium (limite AI alto).
3. **Consenso under-14**: account di 1/2/3 media → all'accesso l'app chiede l'email di un genitore; il genitore approva dal link email inserendo nome e cognome.
4. **Cancellazione account**: Profilo → elimina account online → l'utente e i dati vengono rimossi.

## Consenso genitore under-14 — flusso attivo

Modello ispirato a Google/Roblox/Discord, adattato: **accesso online condizionato all'approvazione del genitore**.

1. Lo studente sotto 14 anni si registra online con `age_band: under14`.
2. Al primo accesso online, se manca un consenso `approved`, l'app blocca l'accesso e chiede l'**email di un genitore**.
3. La Edge Function registra la richiesta in `parent_consents` e invia via Resend un link di approvazione.
4. Il genitore inserisce **nome e cognome** e conferma: consenso registrato con nome e data (audit).
5. Dopo l'approvazione, lo studente puo fare login e usare tutto l'account online. Finché manca il consenso, puo usare il **profilo locale**.

Note:
- La verifica si basa sul possesso dell'email del genitore; per usi ad alto rischio serve verifica d'identità più forte. Testi legali: **bozze da far verificare da un legale**.
- Se la Edge Function `parent-consent` non è deployata, per prudenza l'accesso online under-14 resta bloccato (default negar).
- La pagina di approvazione è `consent.html`, ospitata su GitHub Pages. La Edge Function non restituisce HTML: Supabase converte le risposte HTML delle GET in `text/plain`. Il link email punta a `https://tobiavalllo-theking.github.io/shai/consent.html?token=...` e la pagina comunica con la function solo tramite API JSON.
- GitHub Pages di questo repository usa il branch `main` e la.root `/`: dopo il merge della PR, la pagina statica viene pubblicata automaticamente. Se usi un dominio diverso, imposta `APP_BASE_URL` e ospitala su quel dominio.
