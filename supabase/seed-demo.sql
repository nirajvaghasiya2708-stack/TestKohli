-- =====================================================================
-- French with Kohli: DEMO TEST DATA (optional, for testing only)
--
-- Paste into Supabase → SQL Editor → Run, after the migration files and seed.sql.
-- Running it again resets the demo data to a fresh state.
--
-- Demo logins (all use the password  DemoPass123! ):
--   tutor.demo@example.com      tutor of the Evening batch
--   priya.demo@example.com      student, paid, Morning batch
--   arjun.demo@example.com      student, paid, Evening batch
--   meera.demo@example.com      student, paid, Evening batch
--   rohan.demo@example.com      student, signed up but not paid
--   sana.demo@example.com       student, suspended
--
-- Everything demo uses an @example.com email. To remove ALL demo data before you
-- go live, run only the "1. Remove old demo data" part below.
-- =====================================================================
set search_path = public, extensions;

-- ---------- 1. Remove old demo data ----------
delete from public.daily_tasks
  where created_by in (select id from public.profiles where email like '%@example.com');
delete from public.consult_bookings where email like '%@example.com';
delete from public.inquiries where email like '%@example.com';
delete from auth.users where email like '%@example.com';   -- removes their profiles, enrolments and ticks too

-- ---------- 2. Demo people ----------
create or replace function pg_temp.demo_user(p_email text, p_name text, p_phone text) returns uuid
language plpgsql as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email,
          crypt('DemoPass123!', gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', p_name, 'phone', p_phone, 'whatsapp', p_phone),
          now() - (random() * interval '20 days'), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
  return uid;  -- the sign-up trigger creates the profile
end $$;

do $$
declare
  morning uuid := (select id from public.batches order by sort, start_time limit 1);
  evening uuid := (select id from public.batches order by sort desc, start_time desc limit 1);
  today date := (now() at time zone 'America/Toronto')::date;
  tutor uuid; priya uuid; arjun uuid; meera uuid; rohan uuid; sana uuid;
  slot uuid;
begin
  if morning is null then raise exception 'Run seed.sql first (no batches yet)'; end if;

  tutor := pg_temp.demo_user('tutor.demo@example.com', 'Demo Tutor', '4165550100');
  priya := pg_temp.demo_user('priya.demo@example.com', 'Priya Sharma', '4165550101');
  arjun := pg_temp.demo_user('arjun.demo@example.com', 'Arjun Patel', '4165550102');
  meera := pg_temp.demo_user('meera.demo@example.com', 'Meera Iyer', '4165550103');
  rohan := pg_temp.demo_user('rohan.demo@example.com', 'Rohan Mehta', '4165550104');
  sana  := pg_temp.demo_user('sana.demo@example.com',  'Sana Khan',   '4165550105');

  -- Tutor of the Evening batch, all permissions on
  update public.profiles set role = 'tutor' where id = tutor;
  insert into public.tutor_permissions (tutor_id, library, upload, zoom, roster, tasks) values (tutor, true, true, true, true, true)
    on conflict (tutor_id) do update set library = true, upload = true, zoom = true, roster = true, tasks = true;
  insert into public.batch_tutors (batch_id, tutor_id) values (evening, tutor) on conflict do nothing;

  -- Enrolments (paid ones fill seats; Rohan's checkout was never finished)
  insert into public.enrollments (student_id, plan, batch_id, status, amount_cents, note, paid_at, created_at) values
    (priya, 'p1', morning, 'paid', 89900, 'Demo data', now() - interval '6 days', now() - interval '6 days'),
    (arjun, 'p1', evening, 'paid', 89900, 'Demo data', now() - interval '4 days', now() - interval '4 days'),
    (meera, 'p2', evening, 'paid', 45000, 'Demo data', now() - interval '2 days', now() - interval '2 days'),
    (sana,  'p1', morning, 'paid', 89900, 'Demo data', now() - interval '9 days', now() - interval '9 days'),
    (rohan, 'p1', morning, 'cancelled', 89900, 'Demo data: checkout not finished', null, now() - interval '1 day');
  update public.profiles set suspended = true where id = sana;
  update auth.users set banned_until = now() + interval '100 years' where id = sana;

  -- Daily tasks for today and yesterday
  insert into public.daily_tasks (batch_id, task_date, title, kind, video_url, note, created_by, sort) values
    (morning, today, 'Watch: French alphabet & sounds', 'video', 'https://www.youtube.com/watch?v=ujDtm0hZyII', 'Repeat every letter out loud.', tutor, 1),
    (morning, today, 'Write 5 sentences with être', 'exercise', null, 'Send them on WhatsApp before the next class.', tutor, 2),
    (morning, today - 1, 'Revise numbers 1 to 100', 'article', null, '', tutor, 1);
  insert into public.daily_tasks (batch_id, task_date, title, kind, video_url, note, created_by, sort) values
    (evening, today, 'Watch: Passé composé explained', 'video', 'https://www.youtube.com/watch?v=ujDtm0hZyII', '', tutor, 1),
    (evening, today, 'TEF speaking: introduce yourself (2 min)', 'exercise', null, 'Record yourself and listen back.', tutor, 2);
  insert into public.task_completions (task_id, student_id)
    select id, arjun from public.daily_tasks where batch_id = evening and task_date = today and sort = 1 and created_by = tutor;

  -- Zoom details so students see a class link
  update public.batch_private set zoom_link = 'https://zoom.us/j/0000000000', meeting_id = '000 000 0000', passcode = 'demo'
    where batch_id in (morning, evening) and zoom_link = '';

  -- Consultation slots tomorrow 6:00 pm – 8:00 pm (Toronto), one already booked
  insert into public.consult_slots (starts_at, duration_min)
    select ((today + 1) + time '18:00' + (n * interval '20 minutes')) at time zone 'America/Toronto', 20
    from generate_series(0, 5) n
    on conflict (starts_at) do nothing;
  select id into slot from public.consult_slots
    where starts_at = ((today + 1) + time '18:20') at time zone 'America/Toronto';
  insert into public.consult_bookings (slot_id, starts_at, duration_min, full_name, email, phone, whatsapp, message, status, amount_cents, paid_at)
    select slot, starts_at, 20, 'Kabir Singh', 'kabir.demo@example.com', '4165550199', '4165550199', 'I want to know which phase fits me.', 'paid', 2000, now() - interval '3 hours'
    from public.consult_slots where id = slot;

  -- Inbox messages
  insert into public.inquiries (kind, full_name, email, whatsapp, interest, message, student_id, created_at) values
    ('contact', 'Neha Gupta', 'neha.demo@example.com', '4165550111', 'Phase 1: Grammar', 'Do you have weekend batches?', null, now() - interval '5 hours'),
    ('phase3', 'Arjun Patel', 'arjun.demo@example.com', '4165550102', 'Phase 3: 1:1 sessions', 'I would like 4 sessions before my exam.', arjun, now() - interval '1 day'),
    ('batch_change', 'Priya Sharma', 'priya.demo@example.com', '4165550101', 'Move to Evening batch', 'My work hours changed.', priya, now() - interval '2 days');
end $$;
