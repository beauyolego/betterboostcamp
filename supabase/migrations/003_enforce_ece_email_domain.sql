-- BetterBoostcamp v6 — Server-side @edu.ece.fr / @ece.fr domain lock
-- Prevents direct API / curl signups from non-ECE email addresses.
create table if not exists private.dev_allowlist (
  email text primary key,
  added_at timestamptz not null default now()
);
revoke all on table private.dev_allowlist from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  raw_email text := lower(trim(coalesce(new.email, '')));
  local_part text := split_part(raw_email, '@', 1);
  f_part text := initcap(regexp_replace(split_part(local_part, '.', 1), '[^a-zA-Z0-9-]', '', 'g'));
  l_part text := initcap(regexp_replace(split_part(local_part, '.', 2), '[^a-zA-Z0-9-]', '', 'g'));
  assigned_role text := 'student';
begin
  if raw_email !~ '^[a-z0-9._%+-]+@(edu\.)?ece\.fr$' then
    raise exception 'Acces reserve aux adresses @edu.ece.fr / @ece.fr'
      using errcode = 'check_violation';
  end if;

  if f_part = '' then f_part := 'Etudiant'; end if;
  if l_part = '' then l_part := 'ECE'; end if;

  if exists (select 1 from private.dev_allowlist where email = raw_email) then
    assigned_role := 'dev';
  end if;

  insert into public.profiles (id, email, first_name, last_name, pseudo, role)
  values (
    new.id,
    raw_email,
    f_part,
    l_part,
    lower(f_part) || '_ece',
    assigned_role
  )
  on conflict (id) do update
    set role = case when excluded.role = 'dev' then 'dev' else public.profiles.role end;

  return new;
end;
$$;
