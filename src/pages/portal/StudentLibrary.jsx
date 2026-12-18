import React from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { Alert, Badge, Empty, Loading } from '../../components/ui.jsx';
import { PdfButtons } from '../../components/Media.jsx';
import { loadStudentBase } from './studentData.js';
import { PageHead } from './shared.jsx';

export default function StudentLibrary() {
  const { user } = useAuth();
  const d = useLoad(async () => {
    const base = await loadStudentBase(user.id);
    const [mods, lessons, unlocks] = await Promise.all([
      supabase.from('modules').select('*').order('sort').then(must),
      supabase.from('lessons').select('*').order('sort').then(must),
      base.batchIds.length ? supabase.from('lesson_unlocks').select('lesson_id').in('batch_id', base.batchIds).then(must) : [],
    ]);
    const phases = new Set(base.paid.map((e) => (e.plan === 'p2' ? 2 : 1)));
    return { base, mods: (mods || []).filter((m) => phases.has(m.phase)), lessons: lessons || [], open: new Set((unlocks || []).map((u) => u.lesson_id)) };
  }, [user.id]);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const { mods, lessons, open, base } = d.data;
  if (!base.paid.length) return <><PageHead title="Course library" /><Empty title="No course yet">Your lesson and exercise PDFs appear here after you enrol.</Empty></>;
  return (
    <>
      <PageHead title="Course library" sub="Lesson and exercise PDFs. Your tutor opens each lesson for your batch when you reach it in class." />
      {mods.map((m, i) => {
        const ls = lessons.filter((l) => l.module_id === m.id);
        const n = ls.filter((l) => open.has(l.id)).length;
        return (
          <details key={m.id} className="module" open={i === 0 || undefined}>
            <summary><span>{m.title} <span className="muted small">· {n} of {ls.length} open</span></span></summary>
            <div className="module-body">
              {ls.map((l, j) => {
                const on = open.has(l.id);
                return (
                  <div key={l.id} className={`lesson${on ? '' : ' is-locked'}`}>
                    <div><p className="item-title">{j + 1}. {l.title}</p>{!on ? <p className="item-sub">🔒 Locked · opens when your class reaches it</p> : !l.lesson_path && !l.exercise_path ? <p className="item-sub">PDFs coming soon</p> : null}</div>
                    {on ? (
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        {l.lesson_path ? <PdfButtons path={l.lesson_path} label="Lesson PDF" small /> : null}
                        {l.exercise_path ? <PdfButtons path={l.exercise_path} label="Exercises" small /> : null}
                      </div>
                    ) : <Badge tone="grey">Locked</Badge>}
                  </div>
                );
              })}
            </div>
          </details>
        );
      })}
    </>
  );
}
