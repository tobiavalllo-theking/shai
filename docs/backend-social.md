# Piano backend per i gruppi social (condivisione online)

Stato attuale: il social online MVP è implementato nell'app con Supabase, RLS e Storage privato. Questo documento resta una guida di lavoro: lo SQL va revisionato e testato su un progetto di staging con due account prima della pubblicazione.

## Prerequisiti (già fatti)
- Progetto Supabase attivo, Data API abilitata
- Tabella `student_state` con RLS per lo stato studente
- Account online attivo nell'app (`SHAI_CONFIG` compilato)

## 1. Schema database (SQL bozza)

```sql
-- Funzione helper: membership senza ricorsione nelle policy RLS
create or replace function public.is_group_member(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
$$;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subject text,
  visibility text not null default 'private' check (visibility in ('private','public')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  type text not null default 'note' check (type in ('note','map')),
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  col integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
```

## 2. Row Level Security (bozza)

Abilitare RLS su ogni tabella e creare policy come segue:

- **groups**: select se `visibility = 'public'` oppure `is_group_member(id)` oppure `owner_id = auth.uid()`; insert con `owner_id = auth.uid()`; update/delete solo del proprietario.
- **group_members**: select del proprio membro o di chi è membro del gruppo; insert solo di se stesso (`user_id = auth.uid()`) e solo in gruppi pubblici, già frequentati o di propria proprietà; delete del proprio oppure del proprietario del gruppo.
- **posts / threads / tasks**: select e insert solo per membri del gruppo (`is_group_member(group_id)`), insert con `author_id = auth.uid()`; update/delete dell'autore o del proprietario del gruppo.
- **comments**: select/insert collegati al gruppo del thread; insert solo come se stesso e da membro.
- **reports**: insert di qualsiasi utente autenticato come se stesso; select/update solo del proprietario del gruppo (moderazione).

## 3. Ordine di implementazione

1. **Database**: eseguire lo SQL delle tabelle e delle policy su staging.
2. **Test RLS**: creare due account di test e verificare che un utente non membro non legga gruppi privati e non inserisca post nei gruppi degli altri.
3. **Frontend gruppi**: sostituire lo store locale dei gruppi con chiamate Supabase (lista, crea, unisciti); il proprietario viene aggiunto come `owner` in `group_members` alla creazione.
4. **Frontend contenuti**: appunti, discussioni, commenti e kanban sincronizzati con le tabelle; disconnessione graceful se offline.
5. **Moderazione**: pulsante segnala + esconder/i contenuti solo per il proprietario del gruppo.
6. **Minori**: antes di attivare i social per utenti under 14 serve il flusso di consenso genitore (progetto separato, validazione legale).

## 4. Test finale
- Due account: creato gruppo privato → solo i membri invitati vedono i contenuti.
- Gruppo pubblico → qualsiasi utente autenticato può richiedere accesso.
- Segnalazione contenuto → visibile solo al proprietario del gruppo.
- Eliminazione account → cascade rimuove membership e contenuti dell'utente.


## Hardening applicato nel repository

- `supabase/social-mvp.sql` include policy Storage sicure per path object, UPDATE per `x-upsert`, limiti del bucket, blocco del cambio autore/gruppo e indici sulle foreign key.
- Le policy usano `(select auth.uid())` per ridurre gli initplan RLS.
- La discovery dei gruppi privati resta intenzionale per consentire le richieste di accesso; i contenuti sono visibili solo ai membri.
- Prima della pubblicazione verifica con due account: upload/upsert/download/elimina file, accettazione/rifiuto richiesta, impossibilità di cambiare autore o gruppo e cancellazione account.
- `auth_leaked_password_protection` va attivo dal Dashboard Auth; `rls_auto_enable()` e i permessi delle funzioni definite nel progetto live vanno riverificati con il lint Supabase.
