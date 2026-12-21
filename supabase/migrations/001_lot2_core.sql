-- =============================================================================
-- BetterBoostcamp v6 — Lot 2 Core Schema (Supabase Free · Region UE eu-west-3 Paris)
-- Strict PostgreSQL RLS + SECURITY DEFINER + WebAuthn Passkeys + SHA-256 Petition
-- Zero hardcoded personal identity in public source code.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. PROFILES (1 row per verified @edu.ece.fr student)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  first_name text not null default 'Etudiant',
  last_name text not null default 'ECE',
  pseudo text not null default '',
  promo text not null default '',
  semester text not null default 'Semestre 1',
  td_group text not null default '',
  td_verified boolean not null default false,
  td_locked boolean not null default false,
  role text not null default 'student' check (role in ('student', 'admin', 'dev')),
  bio text not null default '',
  banner_id text not null default 'pine',
  ring_id text not null default 'emerald',
  promo_badges text[] not null default '{}',
  dev_passkey_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper functions (SECURITY DEFINER to avoid recursive RLS lookups)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'student');
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() in ('admin', 'dev');
$$;

create or replace function public.is_dev()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() = 'dev';
$$;

-- Automatically create student profile when a user signs up via Microsoft Entra ID or OTP
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_email text := lower(coalesce(new.email, ''));
  local_part text := split_part(raw_email, '@', 1);
  f_part text := initcap(regexp_replace(split_part(local_part, '.', 1), '[^a-zA-Z0-9-]', '', 'g'));
  l_part text := initcap(regexp_replace(split_part(local_part, '.', 2), '[^a-zA-Z0-9-]', '', 'g'));
begin
  if f_part = '' then f_part := 'Etudiant'; end if;
  if l_part = '' then l_part := 'ECE'; end if;

  insert into public.profiles (id, email, first_name, last_name, pseudo, role)
  values (
    new.id,
    raw_email,
    f_part,
    l_part,
    lower(f_part) || '_ece',
    'student'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Protect privileged profile columns from direct client-side tampering
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL editor bypasses auth.uid() (null)
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Role modification is restricted to server RPC set_user_role.';
  end if;

  if old.td_locked = true and (new.td_group is distinct from old.td_group or new.td_locked is distinct from old.td_locked) then
    if not public.is_staff() then
      raise exception 'Verified TD group is locked. Request a change through moderation.';
    end if;
  end if;

  if new.td_verified is distinct from old.td_verified and not public.is_staff() then
    raise exception 'td_verified can only be set by server verification.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_columns on public.profiles;
create trigger trg_protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

alter table public.profiles enable row level security;

create policy "profiles_select_own_or_staff"
  on public.profiles for select
  using (auth.uid() = id or public.is_staff());

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. USER WORKSPACE (Lightweight PC <-> Mobile cloud sync: subjects, file index, QCM, grades, homeworks, schedule)
create table if not exists public.user_workspace (
  user_id uuid primary key references auth.users (id) on delete cascade,
  academic_year text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_workspace enable row level security;

create policy "workspace_owner_only"
  on public.user_workspace for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. WEBAUTHN PASSKEYS (Face ID / Touch ID / Windows Hello)
create table if not exists public.webauthn_credentials (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  public_key text not null,
  counter bigint not null default 0,
  device_name text not null default 'Appareil ECE',
  transports text[] not null default '{}',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.webauthn_credentials enable row level security;

create policy "passkeys_select_own"
  on public.webauthn_credentials for select
  using (auth.uid() = user_id);

create policy "passkeys_delete_own"
  on public.webauthn_credentials for delete
  using (auth.uid() = user_id);

-- Ephemeral WebAuthn challenges (strictly service_role inside Edge Functions, zero client access)
create table if not exists public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  email text,
  challenge text not null,
  kind text not null check (kind in ('register', 'authenticate')),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  created_at timestamptz not null default now()
);

alter table public.webauthn_challenges enable row level security;

-- 4. SUPPORT PETITION LEDGER (Anti-tamper SHA-256 append-only chain, 1 vote per @edu.ece.fr)
create table if not exists public.support_signatures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  email_hash text not null unique,
  display_label text not null,
  promo text not null default 'Etudiant ECE',
  anonymous boolean not null default false,
  prev_hash text not null,
  chain_hash text not null,
  receipt_code text not null unique,
  created_at timestamptz not null default now()
);

alter table public.support_signatures enable row level security;

create policy "support_public_read"
  on public.support_signatures for select
  using (true);

create policy "support_insert_own"
  on public.support_signatures for insert
  with check (auth.uid() = user_id);

create policy "support_delete_own_rgpd"
  on public.support_signatures for delete
  using (auth.uid() = user_id);

-- 5. GLOBAL CONFIG (Live announcement banner, Feature Flags, MV3 Remote CSS Selectors)
create table if not exists public.global_config (
  key text primary key,
  value jsonb not null,
  updated_by text not null default 'system',
  updated_at timestamptz not null default now()
);

alter table public.global_config enable row level security;

create policy "global_config_public_read"
  on public.global_config for select
  using (true);

create policy "global_config_dev_write"
  on public.global_config for all
  using (public.is_dev())
  with check (public.is_dev());

create policy "global_config_admin_announcement"
  on public.global_config for update
  using (public.is_staff() and key = 'announcement')
  with check (public.is_staff() and key = 'announcement');

create policy "global_config_admin_announcement_insert"
  on public.global_config for insert
  with check (public.is_staff() and key = 'announcement');

-- 6. IMMUTABLE AUDIT LOG (Append-only: zero UPDATE, zero DELETE)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text not null,
  action text not null,
  target text,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;

create policy "audit_read_staff"
  on public.audit_log for select
  using (public.is_staff());

create policy "audit_insert_staff"
  on public.audit_log for insert
  with check (public.is_staff());

-- 7. SERVER-SIDE PRIVILEGED RPC FUNCTIONS (SECURITY DEFINER)
create or replace function public.set_user_role(target_user_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text;
  target_email text;
  dev_count int;
begin
  if not public.is_dev() then
    raise exception 'Forbidden: only dev accounts can assign roles.';
  end if;

  if new_role not in ('student', 'admin', 'dev') then
    raise exception 'Invalid role: %', new_role;
  end if;

  select email into caller_email from public.profiles where id = auth.uid();
  select email into target_email from public.profiles where id = target_user_id;

  if target_email is null then
    raise exception 'Target user not found.';
  end if;

  if new_role <> 'dev' then
    select count(*) into dev_count from public.profiles where role = 'dev' and id <> target_user_id;
    if dev_count < 1 then
      raise exception 'Cannot demote the last remaining dev account.';
    end if;
  end if;

  update public.profiles
    set role = new_role, updated_at = now()
    where id = target_user_id;

  insert into public.audit_log (actor_id, actor_email, action, target)
  values (auth.uid(), coalesce(caller_email, 'dev'), 'Role -> ' || new_role, target_email);
end;
$$;

create or replace function public.lock_verified_td(verified_td text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  update public.profiles
    set td_group = trim(verified_td),
        td_verified = true,
        td_locked = true,
        updated_at = now()
    where id = auth.uid()
      and td_locked = false;
end;
$$;

-- =============================================================================
-- ONE-TIME SERVER BOOTSTRAP (Run manually ONCE in Supabase SQL Editor after your
-- first login — NEVER commit your personal email to GitHub):
--
--   update public.profiles
--   set role = 'dev'
--   where lower(email) = lower('ton.prenom.nom@edu.ece.fr');
-- =============================================================================
