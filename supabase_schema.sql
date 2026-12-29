create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null,
  bio text,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  typing_seconds integer not null check (typing_seconds >= 0),
  edit_count integer not null default 0,
  snapshots jsonb not null default '[]'::jsonb,
  source_type text not null default 'manual' check (source_type in ('manual', 'google_docs')),
  revision_count integer not null default 0 check (revision_count >= 0),
  created_at timestamptz not null default now(),
  constraint posts_source_revision_count_check check (
    (source_type = 'manual' and revision_count = 0 and typing_seconds >= 30)
    or (source_type = 'google_docs' and revision_count >= 2 and typing_seconds >= 0)
  )
);

alter table public.posts drop constraint if exists posts_typing_seconds_check;
alter table public.posts
  add constraint posts_typing_seconds_check check (typing_seconds >= 0);
alter table public.posts
  add column if not exists source_type text not null default 'manual'
    check (source_type in ('manual', 'google_docs'));
alter table public.posts
  add column if not exists revision_count integer not null default 0
    check (revision_count >= 0);
alter table public.posts drop constraint if exists posts_source_revision_count_check;
alter table public.posts
  add constraint posts_source_revision_count_check check (
    (source_type = 'manual' and revision_count = 0 and typing_seconds >= 30)
    or (source_type = 'google_docs' and revision_count >= 2 and typing_seconds >= 0)
  );

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction_type text not null check (reaction_type in ('Thoughtful', 'Well Argued', 'Resonates')),
  unique (post_id, user_id, reaction_type)
);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.reactions enable row level security;

drop policy if exists "Profiles are readable by everyone" on public.profiles;
create policy "Profiles are readable by everyone"
  on public.profiles for select
  using (true);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Posts are readable by everyone" on public.posts;
create policy "Posts are readable by everyone"
  on public.posts for select
  using (true);

drop policy if exists "Users can publish as themselves" on public.posts;
create policy "Users can publish as themselves"
  on public.posts for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Reactions are readable by everyone" on public.reactions;
create policy "Reactions are readable by everyone"
  on public.reactions for select
  using (true);

drop policy if exists "Users can add their own reactions" on public.reactions;
create policy "Users can add their own reactions"
  on public.reactions for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their own reactions" on public.reactions;
create policy "Users can remove their own reactions"
  on public.reactions for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.enforce_post_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  recent_posts integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.author_id::text, 0));

  select count(*)
    into recent_posts
    from public.posts
   where author_id = new.author_id
     and created_at > now() - interval '24 hours';

  if recent_posts >= 2 then
    raise exception 'You can publish at most two essays in a 24-hour period.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists limit_posts_per_day on public.posts;
create trigger limit_posts_per_day
  before insert on public.posts
  for each row execute function public.enforce_post_rate_limit();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  generated_username text;
begin
  generated_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'user_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), '') || '-' || substr(new.id::text, 1, 8),
    split_part(new.email, '@', 1) || '-' || substr(new.id::text, 1, 8),
    'writer-' || substr(new.id::text, 1, 8)
  );
  insert into public.profiles (id, username)
  values (new.id, generated_username);
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();
