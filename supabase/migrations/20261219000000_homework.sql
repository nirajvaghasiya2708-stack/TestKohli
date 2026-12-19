-- =====================================================================
-- French with Kohli: homework submissions (run after the earlier files)
--  * a daily task can ask students to hand in homework
--  * students send PDFs, photos, voice recordings and/or a typed answer
--  * tutors (of that batch) and admins review: comment, Reviewed / Redo, a file back
-- Files live in the private "materials" bucket under
--   homework/<batch_id>/<student_id>/<task_id>/<file>
-- Safe to run again.
-- =====================================================================

alter table public.daily_tasks add column if not exists needs_submission boolean not null default false;

create table if not exists public.homework_submissions (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.daily_tasks (id) on delete cascade,
  batch_id      uuid not null references public.batches (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  text_answer   text not null default '' check (length(text_answer) <= 10000),
  files         jsonb not null default '[]'::jsonb,       -- [{path, name, type, size}]
  status        text not null default 'submitted' check (status in ('submitted', 'reviewed', 'redo')),
  comment       text not null default '' check (length(comment) <= 5000),
  review_files  jsonb not null default '[]'::jsonb,
  reviewer_id   uuid references public.profiles (id) on delete set null,
  submitted_at  timestamptz not null default now(),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (task_id, student_id)
);
create index if not exists homework_batch_idx on public.homework_submissions (batch_id, status, submitted_at desc);
create index if not exists homework_student_idx on public.homework_submissions (student_id);

drop trigger if exists touch_updated_at on public.homework_submissions;
create trigger touch_updated_at before update on public.homework_submissions
  for each row execute function public.touch_updated_at();

alter table public.homework_submissions enable row level security;

-- Who can see a submission: the student who sent it, the batch's tutors (with the tasks or roster
-- permission), and admins. Nobody writes to the table directly: only through the two functions below.
drop policy if exists "homework: read" on public.homework_submissions;
create policy "homework: read" on public.homework_submissions for select using (
  student_id = auth.uid() or public.can_manage(batch_id, 'tasks') or public.can_manage(batch_id, 'roster'));
revoke insert, update, delete on public.homework_submissions from anon, authenticated;
grant select on public.homework_submissions to authenticated;

-- Checks a file list: at most 10 files, each inside this student's own folder for this task.
create or replace function public.homework_files_ok(f jsonb, prefix text) returns boolean
language sql immutable as $$
  select jsonb_typeof(f) = 'array' and jsonb_array_length(f) <= 10
     and not exists (select 1 from jsonb_array_elements(f) x
                     where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'path', '') not like prefix || '%'
                        or coalesce(x ->> 'path', '') like '%..%' or length(coalesce(x ->> 'name', '')) > 200)
$$;

-- Student sends (or re-sends) homework for a task of their own batch.
create or replace function public.submit_homework(p_task uuid, p_text text, p_files jsonb)
returns public.homework_submissions
language plpgsql security definer set search_path = public as $$
declare t public.daily_tasks; r public.homework_submissions; me uuid := auth.uid(); prefix text;
begin
  if me is null then raise exception 'Please log in again.'; end if;
  select * into t from public.daily_tasks where id = p_task;
  if not found or not t.needs_submission then raise exception 'This task does not take homework.'; end if;
  if not public.in_batch(t.batch_id) then raise exception 'This task is not for your batch.'; end if;
  if exists (select 1 from public.profiles where id = me and suspended) then raise exception 'This account is suspended.'; end if;
  p_text := coalesce(trim(p_text), ''); p_files := coalesce(p_files, '[]'::jsonb);
  prefix := 'homework/' || t.batch_id || '/' || me || '/' || t.id || '/';
  if not public.homework_files_ok(p_files, prefix) then raise exception 'Something is wrong with the files. Please upload them again.'; end if;
  if p_text = '' and jsonb_array_length(p_files) = 0 then raise exception 'Add a file, a recording or a typed answer first.'; end if;
  select * into r from public.homework_submissions where task_id = t.id and student_id = me;
  if found and r.status = 'reviewed' then raise exception 'Your teacher has already reviewed this homework.'; end if;
  insert into public.homework_submissions as h (task_id, batch_id, student_id, text_answer, files, status, submitted_at)
  values (t.id, t.batch_id, me, p_text, p_files, 'submitted', now())
  on conflict (task_id, student_id) do update
    set text_answer = excluded.text_answer, files = excluded.files, status = 'submitted', submitted_at = now()
  returning * into r;
  -- Handing in the homework also ticks the task as done.
  insert into public.task_completions (task_id, student_id) values (t.id, me) on conflict do nothing;
  return r;
end $$;

-- Tutor of the batch (tasks permission) or admin reviews it.
create or replace function public.review_homework(p_id uuid, p_status text, p_comment text, p_files jsonb)
returns public.homework_submissions
language plpgsql security definer set search_path = public as $$
declare r public.homework_submissions;
begin
  select * into r from public.homework_submissions where id = p_id;
  if not found then raise exception 'Submission not found.'; end if;
  if not public.can_manage(r.batch_id, 'tasks') then raise exception 'You can only review homework of your own batch.'; end if;
  if p_status not in ('reviewed', 'redo') then raise exception 'Choose Reviewed or Redo.'; end if;
  p_files := coalesce(p_files, '[]'::jsonb);
  if not public.homework_files_ok(p_files, 'homework/' || r.batch_id || '/' || r.student_id || '/' || r.task_id || '/') then
    raise exception 'Something is wrong with the files. Please upload them again.';
  end if;
  update public.homework_submissions
     set status = p_status, comment = coalesce(trim(p_comment), ''), review_files = p_files, reviewer_id = auth.uid(), reviewed_at = now()
   where id = p_id returning * into r;
  return r;
end $$;

revoke all on function public.submit_homework(uuid, text, jsonb) from public, anon;
revoke all on function public.review_homework(uuid, text, text, jsonb) from public, anon;
grant execute on function public.submit_homework(uuid, text, jsonb) to authenticated;
grant execute on function public.review_homework(uuid, text, text, jsonb) to authenticated;

-- ---------- File storage for homework ----------
-- homework/<batch_id>/<student_id>/<task_id>/<file>: the student uploads and reads their own folder;
-- the batch's tutors (tasks permission) and admins read it and add files back into it.
drop policy if exists "homework files: read" on storage.objects;
create policy "homework files: read" on storage.objects for select using (
  bucket_id = 'materials' and split_part(objects.name, '/', 1) = 'homework' and (
    split_part(objects.name, '/', 3) = auth.uid()::text
    or exists (select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2)
               and (public.can_manage(b.id, 'tasks') or public.can_manage(b.id, 'roster')))));

drop policy if exists "homework files: upload" on storage.objects;
create policy "homework files: upload" on storage.objects for insert with check (
  bucket_id = 'materials' and split_part(objects.name, '/', 1) = 'homework' and (
    (split_part(objects.name, '/', 3) = auth.uid()::text
       and exists (select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2) and public.in_batch(b.id)))
    or exists (select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2) and public.can_manage(b.id, 'tasks'))));

drop policy if exists "homework files: delete" on storage.objects;
create policy "homework files: delete" on storage.objects for delete using (
  bucket_id = 'materials' and split_part(objects.name, '/', 1) = 'homework' and (
    split_part(objects.name, '/', 3) = auth.uid()::text
    or exists (select 1 from public.batches b where b.id::text = split_part(objects.name, '/', 2) and public.can_manage(b.id, 'tasks'))));

notify pgrst, 'reload schema';
