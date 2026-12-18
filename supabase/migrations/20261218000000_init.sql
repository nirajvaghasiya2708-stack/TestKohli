-- =====================================================================
-- French with Kohli — database schema, security rules and storage
-- Run once in Supabase: SQL Editor → paste → Run (or `supabase db push`).
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Types ----------
do $$ begin
  create type public.user_role as enum ('student', 'tutor', 'admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.enroll_status as enum ('pending', 'paid', 'cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.booking_status as enum ('pending', 'paid', 'cancelled', 'done');
exception when duplicate_object then null; end $$;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null default '',
  full_name   text not null default '',
  phone       text not null default '',
  whatsapp    text not null default '',
  role        public.user_role not null default 'student',
  created_at  timestamptz not null default now()
);

create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null,
  is_public  boolean not null default true
);

create table if not exists public.batches (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) between 1 and 60),
  start_time    time not null,
  duration_min  int  not null default 120 check (duration_min between 15 and 480),
  days          text not null default 'Mon · Wed · Fri',
  seats         int  not null default 10 check (seats between 1 and 100),
  course        text not null default 'all' check (course in ('all', 'p1', 'p2')),
  starts_on     date,
  active        boolean not null default true,
  sort          int not null default 0,
  created_at    timestamptz not null default now()
);

-- Zoom details are kept apart so only people in the batch can read them.
create table if not exists public.batch_private (
  batch_id        uuid primary key references public.batches (id) on delete cascade,
  zoom_link       text not null default '',
  meeting_id      text not null default '',
  passcode        text not null default '',
  next_class_note text not null default ''
);

create table if not exists public.batch_tutors (
  batch_id  uuid references public.batches (id) on delete cascade,
  tutor_id  uuid references public.profiles (id) on delete cascade,
  primary key (batch_id, tutor_id)
);

create table if not exists public.tutor_permissions (
  tutor_id  uuid primary key references public.profiles (id) on delete cascade,
  library   boolean not null default true,  -- lock / unlock lessons for their batch
  upload    boolean not null default true,  -- add / remove lesson & exercise PDFs
  zoom      boolean not null default true,  -- edit their batch's Zoom link
  roster    boolean not null default true,  -- see their batch's students
  tasks     boolean not null default true   -- daily-task calendar for their batch
);

create table if not exists public.enrollments (
  id                 uuid primary key default gen_random_uuid(),
  student_id         uuid not null references public.profiles (id) on delete cascade,
  plan               text not null check (plan in ('p1', 'p2')),
  batch_id           uuid references public.batches (id) on delete set null,
  status             public.enroll_status not null default 'pending',
  amount_cents       int  not null default 0,
  currency           text not null default 'cad',
  stripe_session_id  text unique,
  note               text not null default '',
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index if not exists enrollments_batch_idx on public.enrollments (batch_id, status);
create index if not exists enrollments_student_idx on public.enrollments (student_id);

create table if not exists public.modules (
  id     uuid primary key default gen_random_uuid(),
  phase  int  not null default 1 check (phase in (1, 2)),
  level  text not null default '',
  title  text not null,
  sort   int  not null default 0
);

create table if not exists public.lessons (
  id             uuid primary key default gen_random_uuid(),
  module_id      uuid not null references public.modules (id) on delete cascade,
  title          text not null,
  sort           int  not null default 0,
  lesson_path    text,
  exercise_path  text,
  created_at     timestamptz not null default now()
);

create table if not exists public.lesson_unlocks (
  batch_id     uuid references public.batches (id) on delete cascade,
  lesson_id    uuid references public.lessons (id) on delete cascade,
  unlocked_at  timestamptz not null default now(),
  primary key (batch_id, lesson_id)
);

create table if not exists public.daily_tasks (
  id          uuid primary key default gen_random_uuid(),
  batch_id    uuid not null references public.batches (id) on delete cascade,
  task_date   date not null,
  title       text not null check (length(trim(title)) between 1 and 200),
  kind        text not null default 'pdf' check (kind in ('pdf', 'video', 'article', 'exercise', 'other')),
  file_path   text,
  video_url   text,
  note        text not null default '',
  sort        int  not null default 0,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists daily_tasks_batch_date_idx on public.daily_tasks (batch_id, task_date);

create table if not exists public.task_completions (
  task_id     uuid references public.daily_tasks (id) on delete cascade,
  student_id  uuid references public.profiles (id) on delete cascade,
  done_at     timestamptz not null default now(),
  primary key (task_id, student_id)
);

create table if not exists public.consult_slots (
  id            uuid primary key default gen_random_uuid(),
  starts_at     timestamptz not null unique,
  duration_min  int not null default 20 check (duration_min between 5 and 240),
  created_at    timestamptz not null default now()
);

create table if not exists public.consult_bookings (
  id                 uuid primary key default gen_random_uuid(),
  slot_id            uuid references public.consult_slots (id) on delete set null,
  starts_at          timestamptz not null,
  duration_min       int not null default 20,
  full_name          text not null,
  email              text not null,
  phone              text not null default '',
  whatsapp           text not null default '',
  message            text not null default '',
  status             public.booking_status not null default 'pending',
  access_token       uuid not null unique default gen_random_uuid(),
  amount_cents       int not null default 0,
  stripe_session_id  text unique,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create unique index if not exists consult_one_paid_booking
  on public.consult_bookings (slot_id) where status in ('paid', 'done');

create table if not exists public.inquiries (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'contact' check (kind in ('contact', 'phase3', 'batch_change')),
  full_name   text not null default '',
  email       text not null default '',
  whatsapp    text not null default '',
  interest    text not null default '',
  message     text not null default '' check (length(message) <= 4000),
  student_id  uuid references public.profiles (id) on delete set null,
  handled     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- Helper functions (used by the security rules) ----------
create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'tutor'))
$$;

create or replace function public.is_tutor_of(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.batch_tutors bt join public.profiles p on p.id = bt.tutor_id
    where bt.batch_id = b and bt.tutor_id = auth.uid() and p.role = 'tutor')
$$;

create or replace function public.tutor_can(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case perm when 'library' then library when 'upload' then upload when 'zoom' then zoom
                     when 'roster' then roster when 'tasks' then tasks else false end
    from public.tutor_permissions where tutor_id = auth.uid()), false)
$$;

create or replace function public.can_manage(b uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_tutor_of(b) and public.tutor_can(perm))
$$;

create or replace function public.in_batch(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments
                 where student_id = auth.uid() and batch_id = b and status = 'paid')
$$;

create or replace function public.setting_int(k text, fallback int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from public.settings where key = k), fallback)
$$;

-- ---------- New sign-ups get a student profile ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone, whatsapp)
  values (new.id, coalesce(new.email, ''),
          left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
          left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 30),
          left(coalesce(new.raw_user_meta_data ->> 'whatsapp', ''), 30))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- People can edit their own name and phone numbers, but never their role or email.
-- (Runs with the caller's rights on purpose, so current_user is the real caller.)
create or replace function public.protect_profile() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  if new.role is distinct from old.role or new.email is distinct from old.email or new.id is distinct from old.id then
    raise exception 'Only the server can change a role or email';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- Belt and braces: signed-in users may only ever update these three profile columns.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, whatsapp) on public.profiles to authenticated;

-- ---------- Public read-only functions ----------
-- Batches with live seat counts (paid + checkouts started in the last 30 minutes).
create or replace function public.public_batches()
returns table (id uuid, name text, start_time time, duration_min int, days text, seats int,
               course text, starts_on date, taken int, seats_left int)
language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.start_time, b.duration_min, b.days, b.seats, b.course, b.starts_on,
         c.n::int, greatest(b.seats - c.n, 0)::int
  from public.batches b
  cross join lateral (
    select count(*) as n from public.enrollments e
    where e.batch_id = b.id
      and (e.status = 'paid' or (e.status = 'pending' and e.created_at > now() - interval '30 minutes'))
  ) c
  where b.active
  order by b.sort, b.start_time
$$;

-- Consultation times a visitor can still book.
create or replace function public.open_consult_slots()
returns table (id uuid, starts_at timestamptz, duration_min int)
language sql stable security definer set search_path = public as $$
  select s.id, s.starts_at, s.duration_min
  from public.consult_slots s
  where s.starts_at > now() + make_interval(hours => public.setting_int('consult_notice_hours', 2))
    and s.starts_at < now() + interval '180 days'
    and not exists (
      select 1 from public.consult_bookings k
      where k.slot_id = s.id
        and (k.status in ('paid', 'done') or (k.status = 'pending' and k.created_at > now() - interval '30 minutes')))
  order by s.starts_at
$$;

-- What the booking page shows. The Zoom link is only revealed once the booking is paid.
create or replace function public.get_booking(p_token uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', k.id, 'starts_at', k.starts_at, 'duration_min', k.duration_min,
    'full_name', k.full_name, 'email', k.email, 'status', k.status,
    'zoom_link', case when k.status in ('paid', 'done')
                      then coalesce((select value #>> '{}' from public.settings where key = 'consult_zoom_link'), '')
                      else '' end,
    'amount_cents', k.amount_cents)
  from public.consult_bookings k where k.access_token = p_token
$$;

-- ---------- Checkout functions (called by the create-checkout Edge Function) ----------
create or replace function public.create_pending_enrollment(p_plan text, p_batch uuid)
returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare
  b public.batches; n int; price int; row public.enrollments;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if p_plan not in ('p1', 'p2') then raise exception 'Unknown course'; end if;
  select * into b from public.batches where id = p_batch for update;
  if not found or not b.active then raise exception 'This batch is not available'; end if;
  if b.course <> 'all' and b.course <> p_plan then raise exception 'This batch is not part of the chosen course'; end if;
  if exists (select 1 from public.enrollments where student_id = auth.uid() and plan = p_plan and status = 'paid') then
    raise exception 'You are already enrolled in this course';
  end if;
  update public.enrollments set status = 'cancelled'
   where student_id = auth.uid() and plan = p_plan and status = 'pending';
  select count(*) into n from public.enrollments
   where batch_id = b.id and (status = 'paid' or (status = 'pending' and created_at > now() - interval '30 minutes'));
  if n >= b.seats then raise exception 'Sorry, this batch is full. Please choose another batch.'; end if;
  price := public.setting_int(case p_plan when 'p1' then 'price_p1_cents' else 'price_p2_cents' end,
                              case p_plan when 'p1' then 89900 else 45000 end);
  insert into public.enrollments (student_id, plan, batch_id, status, amount_cents)
  values (auth.uid(), p_plan, b.id, 'pending', price) returning * into row;
  return row;
end $$;

create or replace function public.create_pending_booking(
  p_slot uuid, p_name text, p_email text, p_phone text, p_whatsapp text, p_message text default '')
returns public.consult_bookings
language plpgsql security definer set search_path = public as $$
declare
  s public.consult_slots; row public.consult_bookings;
begin
  if coalesce(trim(p_name), '') = '' or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter your name and a valid email';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 7 then
    raise exception 'Please enter a valid phone number';
  end if;
  select * into s from public.consult_slots where id = p_slot for update;
  if not found then raise exception 'This time is no longer available'; end if;
  if s.starts_at <= now() + make_interval(hours => public.setting_int('consult_notice_hours', 2)) then
    raise exception 'This time is too soon to book. Please pick a later time.';
  end if;
  update public.consult_bookings set status = 'cancelled'
   where slot_id = s.id and status = 'pending' and created_at <= now() - interval '30 minutes';
  if exists (select 1 from public.consult_bookings where slot_id = s.id
             and (status in ('paid', 'done') or status = 'pending')) then
    raise exception 'Sorry, someone just booked this time. Please pick another time.';
  end if;
  insert into public.consult_bookings (slot_id, starts_at, duration_min, full_name, email, phone, whatsapp, message, amount_cents)
  values (s.id, s.starts_at, s.duration_min, left(trim(p_name), 80), lower(trim(p_email)), left(trim(p_phone), 30),
          left(trim(coalesce(nullif(p_whatsapp, ''), p_phone)), 30), left(coalesce(p_message, ''), 1000),
          public.setting_int('price_consult_cents', 2000))
  returning * into row;
  return row;
end $$;

-- Only the server (Stripe webhook / demo mode) may mark things as paid.
create or replace function public.mark_paid(p_kind text, p_id uuid, p_session text, p_amount int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'enrollment' then
    update public.enrollments set status = 'paid', paid_at = now(),
           stripe_session_id = coalesce(p_session, stripe_session_id),
           amount_cents = coalesce(p_amount, amount_cents)
     where id = p_id and status <> 'paid';
  elsif p_kind = 'booking' then
    update public.consult_bookings set status = 'paid', paid_at = now(),
           stripe_session_id = coalesce(p_session, stripe_session_id),
           amount_cents = coalesce(p_amount, amount_cents)
     where id = p_id and status = 'pending';
  end if;
end $$;

create or replace function public.cancel_pending(p_kind text, p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'enrollment' then
    update public.enrollments set status = 'cancelled' where id = p_id and status = 'pending';
  elsif p_kind = 'booking' then
    update public.consult_bookings set status = 'cancelled' where id = p_id and status = 'pending';
  end if;
end $$;

-- Students in the tutor's (or admin's) batch, with contact details, for the roster.
create or replace function public.batch_roster(p_batch uuid)
returns table (student_id uuid, full_name text, email text, phone text, whatsapp text, plan text, enrolled_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email, p.phone, p.whatsapp, e.plan, coalesce(e.paid_at, e.created_at)
  from public.enrollments e join public.profiles p on p.id = e.student_id
  where e.batch_id = p_batch and e.status = 'paid'
    and (public.is_admin() or (public.is_tutor_of(p_batch) and public.tutor_can('roster')))
  order by p.full_name
$$;

-- Lock down the server-only functions.
revoke all on function public.mark_paid(text, uuid, text, int) from public, anon, authenticated;
revoke all on function public.cancel_pending(text, uuid) from public, anon, authenticated;
grant execute on function public.mark_paid(text, uuid, text, int) to service_role;
grant execute on function public.cancel_pending(text, uuid) to service_role;
revoke all on function public.create_pending_enrollment(text, uuid) from public, anon;
revoke all on function public.create_pending_booking(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_pending_booking(uuid, text, text, text, text, text) to service_role;
grant execute on function public.create_pending_enrollment(text, uuid) to authenticated, service_role;

-- ---------- Row-level security ----------
alter table public.profiles          enable row level security;
alter table public.settings          enable row level security;
alter table public.batches           enable row level security;
alter table public.batch_private     enable row level security;
alter table public.batch_tutors      enable row level security;
alter table public.tutor_permissions enable row level security;
alter table public.enrollments       enable row level security;
alter table public.modules           enable row level security;
alter table public.lessons           enable row level security;
alter table public.lesson_unlocks    enable row level security;
alter table public.daily_tasks       enable row level security;
alter table public.task_completions  enable row level security;
alter table public.consult_slots     enable row level security;
alter table public.consult_bookings  enable row level security;
alter table public.inquiries         enable row level security;

-- profiles
drop policy if exists "profiles: read" on public.profiles;
create policy "profiles: read" on public.profiles for select using (
  id = auth.uid() or public.is_admin()
  or (role in ('tutor', 'admin') and public.is_staff())
  or exists (select 1 from public.enrollments e
             where e.student_id = profiles.id and e.status = 'paid'
               and public.is_tutor_of(e.batch_id) and public.tutor_can('roster')));
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- settings: public keys readable by anyone, everything editable by admins
drop policy if exists "settings: read public" on public.settings;
create policy "settings: read public" on public.settings for select using (is_public or public.is_admin());
drop policy if exists "settings: admin write" on public.settings;
create policy "settings: admin write" on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- batches: everyone can see batches (names, times, seats); admins edit
drop policy if exists "batches: read" on public.batches;
create policy "batches: read" on public.batches for select using (true);
drop policy if exists "batches: admin write" on public.batches;
create policy "batches: admin write" on public.batches for all using (public.is_admin()) with check (public.is_admin());

-- batch_private (Zoom): only that batch's students, its tutors and admins
drop policy if exists "batch_private: read" on public.batch_private;
create policy "batch_private: read" on public.batch_private for select using (
  public.is_admin() or public.is_tutor_of(batch_id) or public.in_batch(batch_id));
drop policy if exists "batch_private: insert" on public.batch_private;
create policy "batch_private: insert" on public.batch_private for insert with check (public.can_manage(batch_id, 'zoom'));
drop policy if exists "batch_private: update" on public.batch_private;
create policy "batch_private: update" on public.batch_private for update
  using (public.can_manage(batch_id, 'zoom')) with check (public.can_manage(batch_id, 'zoom'));

-- batch_tutors: admins assign tutors; tutors see their own assignments
drop policy if exists "batch_tutors: read" on public.batch_tutors;
create policy "batch_tutors: read" on public.batch_tutors for select using (public.is_admin() or tutor_id = auth.uid());
drop policy if exists "batch_tutors: admin write" on public.batch_tutors;
create policy "batch_tutors: admin write" on public.batch_tutors for all using (public.is_admin()) with check (public.is_admin());

-- tutor_permissions
drop policy if exists "tutor_permissions: read" on public.tutor_permissions;
create policy "tutor_permissions: read" on public.tutor_permissions for select using (public.is_admin() or tutor_id = auth.uid());
drop policy if exists "tutor_permissions: admin write" on public.tutor_permissions;
create policy "tutor_permissions: admin write" on public.tutor_permissions for all using (public.is_admin()) with check (public.is_admin());

-- enrollments: students see their own; tutors see their batches; admins manage all
drop policy if exists "enrollments: read" on public.enrollments;
create policy "enrollments: read" on public.enrollments for select using (
  student_id = auth.uid() or public.is_admin() or (public.is_tutor_of(batch_id) and public.tutor_can('roster')));
drop policy if exists "enrollments: admin write" on public.enrollments;
create policy "enrollments: admin write" on public.enrollments for all using (public.is_admin()) with check (public.is_admin());

-- library
drop policy if exists "modules: read" on public.modules;
create policy "modules: read" on public.modules for select using (auth.uid() is not null);
drop policy if exists "modules: write" on public.modules;
create policy "modules: write" on public.modules for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lessons: read" on public.lessons;
create policy "lessons: read" on public.lessons for select using (auth.uid() is not null);
drop policy if exists "lessons: write" on public.lessons;
create policy "lessons: write" on public.lessons for all
  using (public.is_admin() or (public.my_role() = 'tutor' and public.tutor_can('upload')))
  with check (public.is_admin() or (public.my_role() = 'tutor' and public.tutor_can('upload')));

drop policy if exists "lesson_unlocks: read" on public.lesson_unlocks;
create policy "lesson_unlocks: read" on public.lesson_unlocks for select using (
  public.is_admin() or public.is_tutor_of(batch_id) or public.in_batch(batch_id));
drop policy if exists "lesson_unlocks: write" on public.lesson_unlocks;
create policy "lesson_unlocks: write" on public.lesson_unlocks for all
  using (public.can_manage(batch_id, 'library')) with check (public.can_manage(batch_id, 'library'));

-- daily tasks: each batch sees only its own; its tutors and the admins post them
drop policy if exists "daily_tasks: read" on public.daily_tasks;
create policy "daily_tasks: read" on public.daily_tasks for select using (
  public.is_admin() or public.is_tutor_of(batch_id) or public.in_batch(batch_id));
drop policy if exists "daily_tasks: write" on public.daily_tasks;
create policy "daily_tasks: write" on public.daily_tasks for all
  using (public.can_manage(batch_id, 'tasks')) with check (public.can_manage(batch_id, 'tasks'));

drop policy if exists "task_completions: read" on public.task_completions;
create policy "task_completions: read" on public.task_completions for select using (
  student_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.daily_tasks t where t.id = task_id and public.is_tutor_of(t.batch_id)));
drop policy if exists "task_completions: own insert" on public.task_completions;
create policy "task_completions: own insert" on public.task_completions for insert with check (
  student_id = auth.uid()
  and exists (select 1 from public.daily_tasks t where t.id = task_id and public.in_batch(t.batch_id)));
drop policy if exists "task_completions: own delete" on public.task_completions;
create policy "task_completions: own delete" on public.task_completions for delete using (student_id = auth.uid());

-- consultations: admins only (visitors use the functions above)
drop policy if exists "consult_slots: admin" on public.consult_slots;
create policy "consult_slots: admin" on public.consult_slots for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "consult_bookings: admin" on public.consult_bookings;
create policy "consult_bookings: admin" on public.consult_bookings for all using (public.is_admin()) with check (public.is_admin());

-- inquiries: anyone can send one; admins read and handle them
drop policy if exists "inquiries: insert" on public.inquiries;
create policy "inquiries: insert" on public.inquiries for insert with check (
  handled = false and (student_id is null or student_id = auth.uid()));
drop policy if exists "inquiries: admin" on public.inquiries;
create policy "inquiries: admin" on public.inquiries for select using (public.is_admin());
drop policy if exists "inquiries: admin update" on public.inquiries;
create policy "inquiries: admin update" on public.inquiries for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "inquiries: admin delete" on public.inquiries;
create policy "inquiries: admin delete" on public.inquiries for delete using (public.is_admin());

-- ---------- File storage (PDFs) ----------
-- Paths:  library/<lesson_id>/<file>.pdf      tasks/<batch_id>/<file>.pdf
insert into storage.buckets (id, name, public) values ('materials', 'materials', false)
on conflict (id) do nothing;

drop policy if exists "materials: read" on storage.objects;
create policy "materials: read" on storage.objects for select using (
  bucket_id = 'materials' and (
    public.is_admin()
    or (split_part(objects.name, '/', 1) = 'library' and (
          public.is_staff()
          or exists (select 1 from public.lesson_unlocks lu
                     join public.enrollments e on e.batch_id = lu.batch_id and e.status = 'paid'
                     where e.student_id = auth.uid() and lu.lesson_id::text = split_part(objects.name, '/', 2))))
    or (split_part(objects.name, '/', 1) = 'tasks' and exists (
          select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2)
            and (public.is_tutor_of(b.id) or public.in_batch(b.id))))));

drop policy if exists "materials: upload" on storage.objects;
create policy "materials: upload" on storage.objects for insert with check (
  bucket_id = 'materials' and (
    public.is_admin()
    or (split_part(objects.name, '/', 1) = 'library' and public.my_role() = 'tutor' and public.tutor_can('upload'))
    or (split_part(objects.name, '/', 1) = 'tasks' and exists (
          select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2) and public.can_manage(b.id, 'tasks')))));

drop policy if exists "materials: delete" on storage.objects;
create policy "materials: delete" on storage.objects for delete using (
  bucket_id = 'materials' and (
    public.is_admin()
    or (split_part(objects.name, '/', 1) = 'library' and public.my_role() = 'tutor' and public.tutor_can('upload'))
    or (split_part(objects.name, '/', 1) = 'tasks' and exists (
          select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2) and public.can_manage(b.id, 'tasks')))));
