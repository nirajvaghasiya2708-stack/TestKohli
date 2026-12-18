-- =====================================================================
-- French with Kohli — starting data (prices, batches, course outline)
-- Run once after the schema. Safe to run again: it skips what exists.
-- =====================================================================

insert into public.settings (key, value, is_public) values
  ('price_p1_cents',        '89900', true),
  ('price_p2_cents',        '45000', true),
  ('price_p3_cents',        '4500',  true),
  ('price_consult_cents',   '2000',  true),
  ('consult_notice_hours',  '2',     true),
  ('consult_length_min',    '20',    true),
  ('school_timezone',       '"America/Toronto"', true),
  ('contact_whatsapp',      '""',    true),
  ('contact_email',         '""',    true),
  ('consult_zoom_link',     '""',    false)
on conflict (key) do nothing;

insert into public.batches (name, start_time, duration_min, days, seats, course, sort)
select * from (values
  ('Morning batch', time '07:00', 120, 'Mon · Wed · Fri', 10, 'all', 1),
  ('Evening batch', time '20:00', 120, 'Mon · Wed · Fri', 10, 'all', 2)
) v(name, start_time, duration_min, days, seats, course, sort)
where not exists (select 1 from public.batches);

insert into public.batch_private (batch_id)
select id from public.batches on conflict do nothing;

-- Course outline: Phase 1 (A1 → B2) and Phase 2. PDFs are uploaded later in the admin portal.
do $$
declare m uuid; mods jsonb := '[
  {"phase":1,"level":"A1","title":"A1 · Beginner","topics":["Alphabet & pronunciation","Articles & gender","Subject pronouns, être & avoir","Present tense: -er verbs","Negation","Asking questions","Numbers, dates & time","Adjectives: agreement & position","Prepositions of place"]},
  {"phase":1,"level":"A2","title":"A2 · Elementary","topics":["Passé composé with avoir","Passé composé with être","Imparfait","Futur proche","Reflexive verbs","Direct object pronouns (COD)","Indirect object pronouns (COI)","Comparatives & superlatives","Partitive articles"]},
  {"phase":1,"level":"B1","title":"B1 · Intermediate","topics":["Futur simple","Conditionnel présent","Pronouns y & en","Relative pronouns: qui, que, où, dont","Subjonctif présent","Plus-que-parfait","Reported speech","Expressing your opinion","Connectors & linking words"]},
  {"phase":1,"level":"B2","title":"B2 · Upper-intermediate","topics":["Subjonctif vs indicatif","Conditionnel passé & hypotheses","Passive voice","Gérondif & participe présent","Concession & opposition","Cause & consequence","Lequel, auquel, duquel","Formal writing structures","Argumentation for the TEF-TCF"]},
  {"phase":2,"level":"Practice","title":"Phase 2 · Speaking & writing practice","topics":["Introducing yourself","Daily routine & hobbies","Describing places","Giving your opinion","Telling a story","Writing emails & messages"]}
]'::jsonb; x jsonb; t text; i int; mi int := 0;
begin
  if exists (select 1 from public.modules) then return; end if;
  for x in select * from jsonb_array_elements(mods) loop
    mi := mi + 1;
    insert into public.modules (phase, level, title, sort)
    values ((x ->> 'phase')::int, x ->> 'level', x ->> 'title', mi) returning id into m;
    i := 0;
    for t in select * from jsonb_array_elements_text(x -> 'topics') loop
      i := i + 1;
      insert into public.lessons (module_id, title, sort) values (m, t, i);
    end loop;
  end loop;
end $$;
