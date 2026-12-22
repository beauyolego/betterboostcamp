-- =============================================================================
-- BetterBoostcamp v6 — Forum (Promo QCM, Q&A, Campus Alerts) & User Feedbacks
-- =============================================================================

create table if not exists public.user_feedbacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  promo text not null default '',
  q1_feeling text not null,
  q2_sync text not null,
  q3_useful text not null,
  q4_missing text not null,
  q5_comment text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_user_feedbacks_user_created on public.user_feedbacks (user_id, created_at desc);
alter table public.user_feedbacks enable row level security;

create policy user_feedbacks_insert_own on public.user_feedbacks
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_feedbacks_dev_read on public.user_feedbacks
  for select to authenticated
  using (private.is_dev());

create policy user_feedbacks_dev_delete on public.user_feedbacks
  for delete to authenticated
  using (private.is_dev());

create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  promo text not null check (promo in ('ING1', 'ING2', 'ING3', 'ING4', 'ING5', 'AUTRE')),
  subject_name text not null,
  title text not null,
  body text not null,
  resolved boolean not null default false,
  upvotes int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_forum_posts_promo_created on public.forum_posts (promo, created_at desc);
alter table public.forum_posts enable row level security;

create policy forum_posts_read_auth on public.forum_posts
  for select to authenticated
  using (true);

create policy forum_posts_insert_own on public.forum_posts
  for insert to authenticated
  with check (author_id = (select auth.uid()));

create policy forum_posts_update_own_or_staff on public.forum_posts
  for update to authenticated
  using (author_id = (select auth.uid()) or private.is_staff())
  with check (author_id = (select auth.uid()) or private.is_staff());

create policy forum_posts_delete_own_or_staff on public.forum_posts
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_staff());

create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  body text not null,
  upvotes int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_forum_replies_post_id on public.forum_replies (post_id, created_at asc);
alter table public.forum_replies enable row level security;

create policy forum_replies_read_auth on public.forum_replies
  for select to authenticated
  using (true);

create policy forum_replies_insert_own on public.forum_replies
  for insert to authenticated
  with check (author_id = (select auth.uid()));

create policy forum_replies_delete_own_or_staff on public.forum_replies
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_staff());

create table if not exists public.campus_alerts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  category text not null check (category in ('free_room', 'study_crowd', 'dining_crowd', 'gear_loan')),
  campus text not null check (campus in ('Eiffel 1', 'Eiffel 2', 'Eiffel 3', 'Eiffel 4', 'Coeur Defense')),
  location_label text not null default '',
  crowd_level text not null default '',
  details text not null,
  status text not null default 'active' check (status in ('active', 'occupied', 'resolved')),
  confirmations int not null default 1,
  expires_at timestamptz not null default (now() + interval '3 hours'),
  created_at timestamptz not null default now()
);

create index if not exists idx_campus_alerts_expires on public.campus_alerts (expires_at desc);
alter table public.campus_alerts enable row level security;

create policy campus_alerts_read_auth on public.campus_alerts
  for select to authenticated
  using (expires_at > now());

create policy campus_alerts_insert_own on public.campus_alerts
  for insert to authenticated
  with check (author_id = (select auth.uid()));

create policy campus_alerts_update_auth on public.campus_alerts
  for update to authenticated
  using (expires_at > now())
  with check (status in ('active', 'occupied', 'resolved'));

create policy campus_alerts_delete_own_or_staff on public.campus_alerts
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_staff());

create table if not exists public.promo_qcm_packs (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  promo text not null check (promo in ('ING1', 'ING2', 'ING3', 'ING4', 'ING5', 'AUTRE')),
  subject_name text not null,
  title text not null,
  question_count int not null default 0,
  pack_json jsonb not null,
  downloads int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_promo_qcm_promo on public.promo_qcm_packs (promo, created_at desc);
alter table public.promo_qcm_packs enable row level security;

create policy promo_qcm_read_auth on public.promo_qcm_packs
  for select to authenticated
  using (true);

create policy promo_qcm_insert_own on public.promo_qcm_packs
  for insert to authenticated
  with check (author_id = (select auth.uid()));

create policy promo_qcm_delete_own_or_staff on public.promo_qcm_packs
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_staff());
