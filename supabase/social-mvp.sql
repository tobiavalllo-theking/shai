-- S.H.A.I. social online MVP: tabelle e RLS per gruppi condivisi
-- Da eseguire su Supabase → SQL Editor → New query → Run
-- Testato come bozza: valida su staging con due account prima della pubblicazione.

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subject text,
  description text not null default '',
  visibility text not null default 'private' check (visibility in ('private','public')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  member_name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  type text not null default 'note' check (type in ('note','map')),
  title text not null,
  body text not null default '',
  center text,
  nodes jsonb,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.thread_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.thread_likes (
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (thread_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  col integer not null default 0,
  created_at timestamptz not null default now()
);

create or replace function public.is_group_member(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = (select auth.uid()));
$$;

-- ===== Row Level Security =====

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.posts enable row level security;
alter table public.post_comments enable row level security;
alter table public.threads enable row level security;
alter table public.thread_replies enable row level security;
alter table public.thread_likes enable row level security;
alter table public.tasks enable row level security;

-- groups
-- Discovery: tutti gli utenti autenticati vedono l'elenco dei gruppi (privati inclusi),
-- ma i contenuti (posts, thread, task) restano visibles solo ai membri via RLS.
drop policy if exists "groups_select" on public.groups;
create policy "groups_select" on public.groups for select to authenticated
  using (true);
drop policy if exists "groups_insert" on public.groups;
create policy "groups_insert" on public.groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists "groups_update" on public.groups;
create policy "groups_update" on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "groups_delete" on public.groups;
create policy "groups_delete" on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- group_members
drop policy if exists "members_select" on public.group_members;
create policy "members_select" on public.group_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_group_member(group_id));
drop policy if exists "members_insert" on public.group_members;
create policy "members_insert" on public.group_members for insert to authenticated
  with check (
    exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid()))
    or (user_id = (select auth.uid()) and role = 'member' and (exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public') or public.is_group_member(group_id)))
  );
drop policy if exists "members_delete" on public.group_members;
create policy "members_delete" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- posts
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "posts_insert" on public.posts;
create policy "posts_insert" on public.posts for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_group_member(group_id));
drop policy if exists "posts_update" on public.posts;
create policy "posts_update" on public.posts for update to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())))
  with check (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
drop policy if exists "posts_delete" on public.posts;
create policy "posts_delete" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- post_comments
drop policy if exists "pcomments_select" on public.post_comments;
create policy "pcomments_select" on public.post_comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and public.is_group_member(p.group_id)));
drop policy if exists "pcomments_insert" on public.post_comments;
create policy "pcomments_insert" on public.post_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and public.is_group_member(p.group_id)));

-- threads
drop policy if exists "threads_select" on public.threads;
create policy "threads_select" on public.threads for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "threads_insert" on public.threads;
create policy "threads_insert" on public.threads for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_group_member(group_id));
drop policy if exists "threads_update" on public.threads;
create policy "threads_update" on public.threads for update to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())))
  with check (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
drop policy if exists "threads_delete" on public.threads;
create policy "threads_delete" on public.threads for delete to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- thread_replies
drop policy if exists "replies_select" on public.thread_replies;
create policy "replies_select" on public.thread_replies for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "replies_insert" on public.thread_replies;
create policy "replies_insert" on public.thread_replies for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));

-- thread_likes
drop policy if exists "likes_select" on public.thread_likes;
create policy "likes_select" on public.thread_likes for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "likes_insert" on public.thread_likes;
create policy "likes_insert" on public.thread_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "likes_delete" on public.thread_likes;
create policy "likes_delete" on public.thread_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- tasks
drop policy if exists "tasks_select" on public.tasks;
create policy "tasks_select" on public.tasks for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "tasks_insert" on public.tasks;
create policy "tasks_insert" on public.tasks for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_group_member(group_id));
drop policy if exists "tasks_update" on public.tasks;
create policy "tasks_update" on public.tasks for update to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())))
  with check (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
drop policy if exists "tasks_delete" on public.tasks;
create policy "tasks_delete" on public.tasks for delete to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- ===== Richieste di accesso ai gruppi privati =====

create table if not exists public.group_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now()
);

alter table public.group_requests enable row level security;

drop policy if exists "requests_select" on public.group_requests;
create policy "requests_select" on public.group_requests for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
drop policy if exists "requests_insert" on public.group_requests;
create policy "requests_insert" on public.group_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "requests_update" on public.group_requests;
create policy "requests_update" on public.group_requests for update to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- ===== Materiali dei gruppi (Storage privato) =====

insert into storage.buckets (id, name, public) values ('group-files', 'group-files', false)
on conflict (id) do nothing;

drop policy if exists "group_files_select" on storage.objects;
create policy "group_files_select" on storage.objects for select to authenticated
  using (bucket_id = 'group-files' and public.is_group_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "group_files_insert" on storage.objects;
create policy "group_files_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'group-files' and public.is_group_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "group_files_delete" on storage.objects;
create policy "group_files_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'group-files' and exists (select 1 from public.groups g where g.id::text = (storage.foldername(name))[1] and g.owner_id = (select auth.uid())));

-- ===== Hardening: Storage, RLS e performance =====
-- Da eseguire dopo le definizioni precedenti. Non richiede modifiche manuali alle policy esistenti.

create or replace function public.group_id_from_storage_object(object_name text)
returns uuid language sql stable strict set search_path = public as $$
  select case
    when (storage.foldername(object_name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(object_name))[1])::uuid
    else null
  end;
$$;

revoke all on function public.group_id_from_storage_object(text) from public, anon;
grant execute on function public.group_id_from_storage_object(text) to authenticated, service_role;
revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated, service_role;

-- Le policy usano il percorso dell'oggetto, non il nome del gruppo.
drop policy if exists "group_files_select" on storage.objects;
create policy "group_files_select" on storage.objects for select to authenticated
  using (bucket_id = 'group-files' and public.is_group_member(public.group_id_from_storage_object(name)));
drop policy if exists "group_files_insert" on storage.objects;
create policy "group_files_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'group-files' and public.is_group_member(public.group_id_from_storage_object(name)));
drop policy if exists "group_files_update" on storage.objects;
create policy "group_files_update" on storage.objects for update to authenticated
  using (bucket_id = 'group-files' and public.is_group_member(public.group_id_from_storage_object(name)))
  with check (bucket_id = 'group-files' and public.is_group_member(public.group_id_from_storage_object(name)));
drop policy if exists "group_files_delete" on storage.objects;
create policy "group_files_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'group-files' and exists (
    select 1 from public.groups g
    where g.id = public.group_id_from_storage_object(name) and g.owner_id = (select auth.uid())
  ));

update storage.buckets
set file_size_limit = 12582912,
    allowed_mime_types = array[
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    ]::text[]
where id = 'group-files';

-- Una richiesta può essere creata solo come pending e solo per se stessi.
drop policy if exists "requests_insert" on public.group_requests;
create policy "requests_insert" on public.group_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

-- Impedisce di cambiare autore o gruppo durante un update dei contenuti.
create or replace function public.prevent_group_content_reassignment()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.author_id is distinct from old.author_id or new.group_id is distinct from old.group_id then
    raise exception 'Author and group cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_group_content_reassignment() from public, anon;
grant execute on function public.prevent_group_content_reassignment() to authenticated, service_role;

drop trigger if exists posts_no_reassignment on public.posts;
create trigger posts_no_reassignment before update on public.posts
  for each row execute function public.prevent_group_content_reassignment();
drop trigger if exists threads_no_reassignment on public.threads;
create trigger threads_no_reassignment before update on public.threads
  for each row execute function public.prevent_group_content_reassignment();
drop trigger if exists tasks_no_reassignment on public.tasks;
create trigger tasks_no_reassignment before update on public.tasks
  for each row execute function public.prevent_group_content_reassignment();

create index if not exists groups_owner_idx on public.groups(owner_id);
create index if not exists group_members_user_idx on public.group_members(user_id);
create index if not exists posts_group_idx on public.posts(group_id);
create index if not exists posts_author_idx on public.posts(author_id);
create index if not exists post_comments_post_idx on public.post_comments(post_id);
create index if not exists post_comments_author_idx on public.post_comments(author_id);
create index if not exists threads_group_idx on public.threads(group_id);
create index if not exists threads_author_idx on public.threads(author_id);
create index if not exists thread_replies_thread_idx on public.thread_replies(thread_id);
create index if not exists thread_replies_author_idx on public.thread_replies(author_id);
create index if not exists thread_likes_user_idx on public.thread_likes(user_id);
create index if not exists tasks_group_idx on public.tasks(group_id);
create index if not exists tasks_author_idx on public.tasks(author_id);
create index if not exists group_requests_group_idx on public.group_requests(group_id);
create index if not exists group_requests_user_idx on public.group_requests(user_id);
