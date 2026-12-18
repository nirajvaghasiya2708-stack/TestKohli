import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { TASK_KINDS, longDate, todayIso } from '../../lib/format.js';
import { progressFor } from '../../lib/progress.js';
import { Alert, Badge, Card, Empty, Loading } from '../../components/ui.jsx';
import MonthCalendar from '../../components/MonthCalendar.jsx';
import { PdfButtons, YouTube } from '../../components/Media.jsx';
import { loadStudentBase } from './studentData.js';
import { PageHead } from './shared.jsx';

export function TaskBody({ t }) {
  return (
    <>
      {t.note ? <p className="small" style={{ color: 'var(--text)' }}>{t.note}</p> : null}
      {t.kind === 'video' && t.video_url ? <YouTube url={t.video_url} title={t.title} /> : null}
      {t.file_path ? <PdfButtons path={t.file_path} small title={t.title} /> : null}
      {t.kind !== 'video' && !t.file_path && t.video_url ? <a href={t.video_url} target="_blank" rel="noopener noreferrer" className="link">Open link</a> : null}
    </>
  );
}

export default function StudentTasks() {
  const { user } = useAuth();
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [day, setDay] = useState(today);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const d = useLoad(async () => {
    const base = await loadStudentBase(user.id);
    if (!base.batchIds.length) return { ...base, tasks: [], done: new Set() };
    const [tasks, comp] = await Promise.all([
      supabase.from('daily_tasks').select('*').in('batch_id', base.batchIds).order('task_date').order('sort').order('created_at').then(must),
      supabase.from('task_completions').select('task_id').eq('student_id', user.id).then(must),
    ]);
    return { ...base, tasks: tasks || [], done: new Set((comp || []).map((c) => c.task_id)) };
  }, [user.id]);
  const doneSet = done || d.data?.done || new Set();
  const byDay = useMemo(() => {
    const m = {}; (d.data?.tasks || []).forEach((t) => { (m[t.task_date] = m[t.task_date] || []).push(t); }); return m;
  }, [d.data]);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  if (!d.data.batchIds.length) return <><PageHead title="Daily tasks" /><Empty title="No batch yet">Your daily tasks appear here after you enrol in a batch.</Empty></>;
  const p = progressFor(d.data.tasks, doneSet);
  const list = byDay[day] || [];

  const toggle = async (t) => {
    setErr('');
    const next = new Set(doneSet);
    const isDone = next.has(t.id);
    if (isDone) next.delete(t.id); else next.add(t.id);
    setDone(next);
    const { error } = isDone
      ? await supabase.from('task_completions').delete().eq('task_id', t.id).eq('student_id', user.id)
      : await supabase.from('task_completions').insert({ task_id: t.id, student_id: user.id });
    if (error) { setErr('Could not save. Please try again.'); setDone(doneSet); }
  };

  return (
    <>
      <PageHead title="Daily tasks" sub="Tasks your tutor posts for your batch. Tick each one when you finish it." />
      <div className="stats3">
        <div className="stat"><p className="stat-label">Today</p><p className="stat-value">{p.today}</p></div>
        <div className="stat"><p className="stat-label">This week</p><p className="stat-value">{p.week}</p></div>
        <div className="stat"><p className="stat-label">Streak</p><p className="stat-value">{p.streak} {p.streak === 1 ? 'day' : 'days'}</p><div className="progress" aria-label={`${p.pct}% of tasks done`}><i style={{ width: `${p.pct}%` }} /></div><p className="stat-sub">{p.pct}% of all tasks done</p></div>
      </div>
      <div className="split cal-wide">
        <Card className="cal-card">
          <MonthCalendar month={month} onMonth={setMonth} selected={day} onSelect={setDay}
            info={(iso) => {
              const l = byDay[iso]; if (!l) return { label: `${longDate(iso)}, no tasks` };
              const c = l.filter((t) => doneSet.has(t.id)).length;
              return { sub: `${c}/${l.length}`, tone: c === l.length ? 'green' : iso < today ? 'red' : 'blue', label: `${longDate(iso)}, ${c} of ${l.length} tasks done` };
            }} />
        </Card>
        <Card title={longDate(day) + (day === today ? ' · today' : '')}>
          <Alert kind="error">{err}</Alert>
          {list.length ? list.map((t) => {
            const k = TASK_KINDS[t.kind] || TASK_KINDS.other;
            const isDone = doneSet.has(t.id);
            return (
              <div key={t.id} className={`task${isDone ? ' is-done' : ''}`}>
                <button type="button" role="checkbox" aria-checked={isDone ? 'true' : 'false'} aria-label={`Mark done: ${t.title}`} className="task-check" onClick={() => toggle(t)}>{isDone ? '✓' : ''}</button>
                <div className="stack" style={{ gap: 8 }}>
                  <div><span className="badge" style={{ background: k.bg, color: k.fg }}>{t.label || k.label}</span><p className="task-title" style={{ marginTop: 4 }}>{t.title}</p></div>
                  <TaskBody t={t} />
                </div>
              </div>
            );
          }) : <Empty title="No tasks on this day">Pick a day with a number on the calendar.</Empty>}
        </Card>
      </div>
    </>
  );
}
