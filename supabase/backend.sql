-- S.H.A.I. backend: consenso genitore, subscription Premium, usage AI, documenti per RAG.
-- Da eseguire su Supabase → SQL Editor → New query → Run (idempotente).
-- Le Edge Function usano la service_role key SOLO lato server: non va mai messa nell'app.

-- ---------- Consenso genitore (under-14) ----------
create table if not exists public.parent_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_email text not null,
  token uuid not null default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'revoked')),
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
alter table public.parent_consents add column if not exists parent_name text;
alter table public.parent_consents add column if not exists language text not null default 'it';
alter table public.parent_consents enable row level security;
drop policy if exists "parent_consents_select_own" on public.parent_consents;
create policy "parent_consents_select_own" on public.parent_consents
  for select to authenticated using ((select auth.uid()) = user_id);
-- insert/approve solo via Edge Function (service_role)

-- ---------- Subscription Premium (scritta solo dal webhook Stripe) ----------
create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  status text not null default 'free',
  plan text not null default 'free',
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.user_subscriptions enable row level security;
drop policy if exists "subscriptions_select_own" on public.user_subscriptions;
create policy "subscriptions_select_own" on public.user_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

-- ---------- Usage AI giornaliero (contatore server-side, anti-baro) ----------
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
-- nessuna policy per authenticated: sola la service_role (Edge Function) legge/scrive

-- ---------- Documenti dello studente per la ricerca AI (RAG) ----------
create table if not exists public.student_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);
alter table public.student_documents enable row level security;
drop policy if exists "documents_select_own" on public.student_documents;
create policy "documents_select_own" on public.student_documents
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "documents_insert_own" on public.student_documents;
create policy "documents_insert_own" on public.student_documents
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "documents_delete_own" on public.student_documents;
create policy "documents_delete_own" on public.student_documents
  for delete to authenticated using ((select auth.uid()) = user_id);

create unique index if not exists parent_consents_token_idx on public.parent_consents(token);

create index if not exists parent_consents_user_created_idx
  on public.parent_consents(user_id, created_at desc);
