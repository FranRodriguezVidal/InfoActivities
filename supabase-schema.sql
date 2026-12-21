-- InfoActivities: esquema seguro y reejecutable para Supabase
-- Ejecuta este SQL en el SQL editor de Supabase una sola vez.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null check (role in ('admin', 'volunteer', 'guest')),
  active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellidos text not null,
  email text,
  dni text,
  telefono text,
  fecha_nacimiento date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  fecha_inicio date not null,
  fecha_fin date,
  ubicacion text,
  plazas integer not null default 0 check (plazas >= 0),
  cover_image text,
  selected_participant_ids text[] not null default array[]::text[],
  attendance_by_participant jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.activities add column if not exists cover_image text;
alter table public.activities add column if not exists selected_participant_ids text[] not null default array[]::text[];
alter table public.activities add column if not exists attendance_by_participant jsonb not null default '{}'::jsonb;

create table if not exists public.activity_assignments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (activity_id, profile_id)
);

create unique index if not exists profiles_auth_user_id_unique
  on public.profiles (auth_user_id)
  where auth_user_id is not null;

create unique index if not exists profiles_email_unique
  on public.profiles (lower(email));

alter table public.profiles
  enable row level security;

alter table public.participants
  enable row level security;

alter table public.activities
  enable row level security;

alter table public.activity_assignments
  enable row level security;

-- Limpieza de dependencias para poder reejecutar el script.
drop trigger if exists on_auth_user_created on auth.users;

drop policy if exists "profiles_admin_all" on public.profiles;
drop policy if exists "profiles_self_read" on public.profiles;
drop policy if exists "profiles_self_insert" on public.profiles;
drop policy if exists "profiles_self_update" on public.profiles;
drop policy if exists "participants_volunteers_read" on public.participants;
drop policy if exists "participants_admin_manage" on public.participants;

alter table public.participants add column if not exists dni text;
alter table public.participants add column if not exists telefono text;
drop policy if exists "activities_admin_manage" on public.activities;
drop policy if exists "activities_role_read" on public.activities;
drop policy if exists "activities_guest_assigned_only" on public.activities;
drop policy if exists "assignments_admin_manage" on public.activity_assignments;
drop policy if exists "assignments_guest_self_read" on public.activity_assignments;
drop policy if exists "assignments_admin_read" on public.activity_assignments;

drop function if exists public.is_admin_user() cascade;
drop function if exists public.is_staff_user() cascade;
drop function if exists public.ensure_profile_for_current_user(text, text, text) cascade;
drop function if exists public.ensure_profile_for_current_user(text, text, text, text) cascade;
drop function if exists public.handle_new_user() cascade;

create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.role = 'admin'
      and p.active = true
  );
$$;

create or replace function public.is_staff_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.role in ('admin', 'volunteer')
      and p.active = true
  );
$$;

create or replace function public.ensure_profile_for_current_user(
  p_email text,
  p_full_name text default null,
  p_role text default 'volunteer'
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_full_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_role text := lower(trim(coalesce(p_role, 'volunteer')));
begin
  if auth.uid() is null then
    raise exception 'Usuario no autenticado';
  end if;

  if v_email = '' then
    raise exception 'Email obligatorio';
  end if;

  if v_full_name is null then
    v_full_name := split_part(v_email, '@', 1);
  end if;

  if v_role not in ('admin', 'volunteer', 'guest') then
    v_role := 'volunteer';
  end if;

  insert into public.profiles (auth_user_id, full_name, email, role, active)
  values (
    auth.uid(),
    v_full_name,
    v_email,
    v_role,
    true
  )
  on conflict (auth_user_id) do update set
    full_name = excluded.full_name,
    email = excluded.email,
    role = excluded.role,
    active = true,
    updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));
begin
  insert into public.profiles (auth_user_id, full_name, email, role, active)
  values (
    new.id,
    v_full_name,
    new.email,
    'volunteer',
    true
  )
  on conflict (auth_user_id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    email = excluded.email,
    updated_at = now();

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create policy "profiles_admin_all"
on public.profiles
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "profiles_self_read"
on public.profiles
for select
using (
  auth.uid() is not null and (
    auth_user_id = auth.uid() or public.is_admin_user()
  )
);

create policy "profiles_self_insert"
on public.profiles
for insert
with check (
  auth.uid() is not null and auth_user_id = auth.uid()
);

create policy "profiles_self_update"
on public.profiles
for update
using (
  auth.uid() is not null and (
    auth_user_id = auth.uid() or public.is_admin_user()
  )
)
with check (
  auth.uid() is not null and (
    auth_user_id = auth.uid() or public.is_admin_user()
  )
);

create policy "participants_volunteers_read"
on public.participants
for select
using (
  auth.uid() is not null and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.role in ('admin', 'volunteer')
      and p.active = true
  )
);

create policy "participants_admin_manage"
on public.participants
for all
using (
  auth.uid() is not null and public.is_staff_user()
)
with check (
  auth.uid() is not null and public.is_staff_user()
);

create policy "activities_admin_manage"
on public.activities
for all
using (
  auth.uid() is not null and public.is_staff_user()
)
with check (
  auth.uid() is not null and public.is_staff_user()
);

create policy "activities_role_read"
on public.activities
for select
using (
  auth.uid() is not null and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.role in ('admin', 'volunteer')
      and p.active = true
  )
);

create policy "activities_guest_assigned_only"
on public.activities
for select
using (
  auth.uid() is not null and exists (
    select 1
    from public.activity_assignments aa
    join public.profiles p on p.id = aa.profile_id
    where aa.activity_id = activities.id
      and p.auth_user_id = auth.uid()
      and p.role = 'guest'
      and p.active = true
  )
);

create policy "assignments_admin_manage"
on public.activity_assignments
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "assignments_guest_self_read"
on public.activity_assignments
for select
using (
  auth.uid() is not null and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.id = activity_assignments.profile_id
      and p.role = 'guest'
      and p.active = true
  )
);

create policy "assignments_admin_read"
on public.activity_assignments
for select
using (
  auth.uid() is not null and public.is_admin_user()
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
on storage.objects
for select
using (bucket_id = 'avatars');

drop policy if exists "avatars_owner_insert" on storage.objects;
create policy "avatars_owner_insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and (storage.foldername(name))[1] = p.id::text
  )
);

drop policy if exists "avatars_owner_update" on storage.objects;
create policy "avatars_owner_update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'avatars'
  and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and (storage.foldername(name))[1] = p.id::text
  )
)
with check (
  bucket_id = 'avatars'
  and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and (storage.foldername(name))[1] = p.id::text
  )
);

drop policy if exists "avatars_owner_delete" on storage.objects;
create policy "avatars_owner_delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'avatars'
  and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and (storage.foldername(name))[1] = p.id::text
  )
);
