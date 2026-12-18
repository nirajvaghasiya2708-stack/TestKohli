-- =====================================================================
-- Update 1 — editable tag on daily tasks (e.g. "Homework", "Listening").
-- Run in Supabase → SQL Editor after the first file. Safe to run again.
-- =====================================================================
alter table public.daily_tasks add column if not exists label text not null default '';
do $$ begin
  alter table public.daily_tasks add constraint daily_tasks_label_len check (length(label) <= 40);
exception when duplicate_object then null; end $$;
