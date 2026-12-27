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
npx --yes supabase@3.8.0 login
npx --yes supabase@3.8.0 link --project-ref mycfbuhhgkmwpjwcolfj
```

Segreti (con le tue chiavi):

```bash
npx --yes supabase@3.8.0 secrets set RESEND_API_KEY=re_...
npx --yes supabase@3.8.0 secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_PRICE_ID=price_...
npx --yes supabase@3.8.0 secrets set APP_BASE_URL=https://tobiavalllo-theking.github.io/shai
npx --yes supabase@3.8.0 secrets set APP_LOGO_URL=https://tobiavalllo-theking.github.io/shai/assets/shai-logo.webp
```

Deploy delle funzioni necessarie (NIENTE ai-assistant, non in uso):

```bash
npx --yes supabase@3.8.0 functions deploy parent-consent --remote=mycfbuhhgkmwpjwcolfj --use-api --no-verify-jwt
npx --yes supabase@3.8.0 functions deploy stripe-checkout --remote=mycfbuhhgkmwpjwcolfj --use-api
npx --yes supabase@3.8.0 functions deploy stripe-webhook --remote=mycfbuhhgkmwpjwcolfj --use-api
```

## Passo 4 — Webhook Stripe (da dashboard)

Stripe dashboard (Test) → **Developers → Webhooks → Add endpoint**:

- URL: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`
- Eventi: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.

Copia lo **Signing secret** (`whsec_...`) e:

```bash
npx --yes supabase@3.8.0 secrets set STRIPE_WEBHOOK_SECRET=whsec_...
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
5. Dopo l'approvazione, lo studente può fare login e usare tutto l'account online. Finché manca il consenso, può usare il **profilo locale**.

Note:
- La verifica si basa sul possesso dell'email del genitore; per usi ad alto rischio serve verifica d'identità più forte. Testi legali: **bozze da far verificare da un legale**.
- Se la Edge Function `parent-consent` non è deployata, per prudenza l'accesso online under-14 resta bloccato (default negar).
- La pagina di approvazione è `consent.html`, ospitata su GitHub Pages. La Edge Function non restituisce HTML: Supabase converte le risposte HTML delle GET in `text/plain`. Il link email punta a `https://tobiavalllo-theking.github.io/shai/consent.html?token=...&lang=...` e la pagina comunica con la function solo tramite API JSON. I link pending scadono dopo 7 giorni; le richieste di consenso sono limitate a 3 all'ora per utente.
- GitHub Pages di questo repository usa il branch `main` e la root `/`: dopo il merge della PR, la pagina statica viene pubblicata automaticamente. Se usi un dominio diverso, imposta `APP_BASE_URL` e ospitala su quel dominio.


## Email Auth brandizzate e multilingua

La function `supabase/functions/send-email/index.ts` implementa il **Send Email Auth Hook** ufficiale di Supabase con verifica Standard Webhooks, Resend, logo S.H.A.I., HTML e fallback testuale. La lingua viene letta da `user_metadata.language` (o `preferred_language`/`i18n`) e fallback all'italiano. L'app salva `language` nei metadati al signup.

Attivazione manuale richiesta (nessuna operazione è stata eseguita dal repository):

1. Esegui `supabase/backend.sql`, `supabase/delete-account.sql` e, se usi i gruppi, `supabase/social-mvp.sql` in Supabase SQL Editor dopo averli revisionati.
2. Configura i segreti `RESEND_API_KEY`, `RESEND_FROM`, `APP_BASE_URL`, `APP_LOGO_URL` e `SEND_EMAIL_HOOK_SECRET`.
3. Deploy della function con:
   ```bash
   npx --yes supabase@3.8.0 functions deploy send-email --remote=mycfbuhhgkmwpjwcolfj --use-api --no-verify-jwt
   ```
4. In Supabase Dashboard → **Authentication → Hooks → Send Email**, scegli HTTPS, inserisci `https://<project-ref>.supabase.co/functions/v1/send-email`, genera il secret e salvalo come `SEND_EMAIL_HOOK_SECRET`.
5. Verifica che il provider email sia attivo e testa signup, recovery, magic link e cambio email con account `it`, `en`, `fr`, `de`, `es`, `pt`.

Per il cambio email sicuro vengono inviate due email con i token corretti; controlla il setting **Secure email change** in Auth → Settings.

## Hardening e verifica Supabase

- `social-mvp.sql` corregge le policy Storage, aggiunge UPDATE per `x-upsert`, limita bucket `group-files` a 12 MB e ai tipi supportati, blocca cambio autore/gruppo e aggiunge indici.
- `delete-account.sql` richiede un utente autenticato e revoca i permessi a `anon`.
- `groups_select` mantiene la discovery dei gruppi privati per consentire le richieste di accesso: i contenuti restano protetti da membership RLS. Se la discovery privata non è desiderata, serve una decisione prodotto separata.
- Attiva **Leaked password protection** in Supabase Auth → Settings dopo la revisione.
- Esegui i test RLS con due account e verifica upload/upsert/download/elimina file, accettazione richiesta gruppo e cancellazione account. Non sono stati eseguiti contro il progetto live.
