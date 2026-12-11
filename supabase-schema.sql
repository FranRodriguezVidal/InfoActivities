-- InfoActivities: esquema inicial seguro para Supabase
-- Ejecuta este SQL en el SQL editor de Supabase.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete cascade unique,
  full_name text not null,
  email text not null unique,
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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_assignments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (activity_id, profile_id)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (auth_user_id, full_name, email, role, active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    'volunteer',
    true
  )
  on conflict (auth_user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.participants enable row level security;
alter table public.activities enable row level security;
alter table public.activity_assignments enable row level security;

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

create policy "Admin can manage all profiles"
on public.profiles
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "Users can view their own profile"
on public.profiles
for select
using (
  auth.uid() is not null and (
    auth_user_id = auth.uid() or public.is_admin_user()
  )
);

create policy "Users can create their own profile"
on public.profiles
for insert
with check (
  auth.uid() is not null and auth_user_id = auth.uid()
);

create policy "Admin can upsert profiles"
on public.profiles
for insert
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "Users can update their own profile"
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

create policy "Volunteers can view general participants"
on public.participants
for select
using (
  auth.uid() is not null and exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid() and p.role in ('admin', 'volunteer')
  )
);

create policy "Admins can manage participants"
on public.participants
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "Admins manage activities"
on public.activities
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "Volunteers and admins can view activities"
on public.activities
for select
using (
  auth.uid() is not null and exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid() and p.role in ('admin', 'volunteer')
  )
);

create policy "Guests can view assigned activity only"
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
  )
);

create policy "Admins manage assignments"
on public.activity_assignments
for all
using (
  auth.uid() is not null and public.is_admin_user()
)
with check (
  auth.uid() is not null and public.is_admin_user()
);

create policy "Guests view their own assignments"
on public.activity_assignments
for select
using (
  auth.uid() is not null and exists (
    select 1
    from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.id = activity_assignments.profile_id
      and p.role = 'guest'
  )
);

create policy "Admins can read all assignments"
on public.activity_assignments
for select
using (
  auth.uid() is not null and public.is_admin_user()
);
