-- =====================================================================
-- French with Kohli: admin tools (run after the first two files)
--  * suspend / reactivate accounts (checked by the database itself)
--  * updated_at on the main tables
--  * spam limits on the contact form and consultation checkouts
-- Safe to run again.
-- =====================================================================

-- ---------- Suspended accounts ----------
alter table public.profiles add column if not exists suspended boolean not null default false;

-- Every permission check below now ignores suspended accounts, so a suspended
-- person sees no batches, tasks, files or admin pages even with an old login.
create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and not suspended
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and not suspended)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'tutor') and not suspended)
$$;

create or replace function public.is_tutor_of(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.batch_tutors bt join public.profiles p on p.id = bt.tutor_id
    where bt.batch_id = b and bt.tutor_id = auth.uid() and p.role = 'tutor' and not p.suspended)
$$;

create or replace function public.in_batch(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments e join public.profiles p on p.id = e.student_id
                 where e.student_id = auth.uid() and e.batch_id = b and e.status = 'paid' and not p.suspended)
$$;

-- People still can't change their own suspended flag (only the 3 columns granted earlier).
create or replace function public.protect_profile() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  if new.role is distinct from old.role or new.email is distinct from old.email or new.id is distinct from old.id
     or new.suspended is distinct from old.suspended then
    raise exception 'Only the server can change a role, email or account status';
  end if;
  return new;
end $$;

-- A suspended student can't start a new checkout either.
create or replace function public.block_suspended_enrollment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = new.student_id and suspended) then
    raise exception 'This account is suspended. Please contact us.';
  end if;
  return new;
end $$;
drop trigger if exists block_suspended_enrollment on public.enrollments;
create trigger block_suspended_enrollment before insert on public.enrollments
  for each row execute function public.block_suspended_enrollment();

-- ---------- updated_at ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'batches', 'enrollments', 'daily_tasks', 'consult_bookings', 'inquiries', 'settings'] loop
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- Spam limits ----------
-- Contact form: at most 5 messages per email per hour, and 60 per hour in total.
create or replace function public.limit_inquiries() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
begin
  -- No limit for the server or for you in the SQL editor; visitors and students are limited.
  if who is null or who = 'service_role' then return new; end if;
  if length(new.full_name) > 120 or length(new.email) > 200 or length(new.whatsapp) > 40 or length(new.interest) > 200 then
    raise exception 'Please shorten your message details';
  end if;
  if new.email <> '' and (select count(*) from public.inquiries
      where lower(email) = lower(new.email) and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have sent several messages already. Please wait a little or message us on WhatsApp.';
  end if;
  if (select count(*) from public.inquiries where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'We are getting a lot of messages right now. Please try again later or message us on WhatsApp.';
  end if;
  return new;
end $$;
drop trigger if exists limit_inquiries on public.inquiries;
create trigger limit_inquiries before insert on public.inquiries
  for each row execute function public.limit_inquiries();

-- Consultations: at most 3 unpaid checkouts per email in 30 minutes (stops slot-holding).
create or replace function public.limit_pending_bookings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' and (select count(*) from public.consult_bookings
      where lower(email) = lower(new.email) and status = 'pending' and created_at > now() - interval '30 minutes') >= 3 then
    raise exception 'You started several checkouts already. Please finish one or wait 30 minutes.';
  end if;
  return new;
end $$;
drop trigger if exists limit_pending_bookings on public.consult_bookings;
create trigger limit_pending_bookings before insert on public.consult_bookings
  for each row execute function public.limit_pending_bookings();

create index if not exists inquiries_created_idx on public.inquiries (created_at desc);
create index if not exists inquiries_email_idx on public.inquiries (lower(email), created_at desc);
create index if not exists bookings_email_idx on public.consult_bookings (lower(email), created_at desc);
