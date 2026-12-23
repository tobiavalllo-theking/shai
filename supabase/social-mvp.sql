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
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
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
drop policy if exists "groups_select" on public.groups;
create policy "groups_select" on public.groups for select to authenticated
  using (visibility = 'public' or owner_id = auth.uid() or public.is_group_member(id));
drop policy if exists "groups_insert" on public.groups;
create policy "groups_insert" on public.groups for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "groups_update" on public.groups;
create policy "groups_update" on public.groups for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "groups_delete" on public.groups;
create policy "groups_delete" on public.groups for delete to authenticated
  using (owner_id = auth.uid());

-- group_members
drop policy if exists "members_select" on public.group_members;
create policy "members_select" on public.group_members for select to authenticated
  using (user_id = auth.uid() or public.is_group_member(group_id));
drop policy if exists "members_insert" on public.group_members;
create policy "members_insert" on public.group_members for insert to authenticated
  with check (user_id = auth.uid() and (
    (role = 'owner' and exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()))
    or (role = 'member' and (exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public') or public.is_group_member(group_id)))
  ));
drop policy if exists "members_delete" on public.group_members;
create policy "members_delete" on public.group_members for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));

-- posts
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "posts_insert" on public.posts;
create policy "posts_insert" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "posts_update" on public.posts;
create policy "posts_update" on public.posts for update to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
drop policy if exists "posts_delete" on public.posts;
create policy "posts_delete" on public.posts for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));

-- post_comments
drop policy if exists "pcomments_select" on public.post_comments;
create policy "pcomments_select" on public.post_comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and public.is_group_member(p.group_id)));
drop policy if exists "pcomments_insert" on public.post_comments;
create policy "pcomments_insert" on public.post_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id and public.is_group_member(p.group_id)));

-- threads
drop policy if exists "threads_select" on public.threads;
create policy "threads_select" on public.threads for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "threads_insert" on public.threads;
create policy "threads_insert" on public.threads for insert to authenticated
  with check (author_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "threads_update" on public.threads;
create policy "threads_update" on public.threads for update to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
drop policy if exists "threads_delete" on public.threads;
create policy "threads_delete" on public.threads for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));

-- thread_replies
drop policy if exists "replies_select" on public.thread_replies;
create policy "replies_select" on public.thread_replies for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "replies_insert" on public.thread_replies;
create policy "replies_insert" on public.thread_replies for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));

-- thread_likes
drop policy if exists "likes_select" on public.thread_likes;
create policy "likes_select" on public.thread_likes for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "likes_insert" on public.thread_likes;
create policy "likes_insert" on public.thread_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and public.is_group_member(t.group_id)));
drop policy if exists "likes_delete" on public.thread_likes;
create policy "likes_delete" on public.thread_likes for delete to authenticated
  using (user_id = auth.uid());

-- tasks
drop policy if exists "tasks_select" on public.tasks;
create policy "tasks_select" on public.tasks for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists "tasks_insert" on public.tasks;
create policy "tasks_insert" on public.tasks for insert to authenticated
  with check (author_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "tasks_update" on public.tasks;
create policy "tasks_update" on public.tasks for update to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
drop policy if exists "tasks_delete" on public.tasks;
create policy "tasks_delete" on public.tasks for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
