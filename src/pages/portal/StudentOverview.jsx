import React, { useState } from 'react';
import { Link } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, TASK_KINDS, addDays, longDate, todayIso } from '../../lib/format.js';
import { Alert, Badge, Button, Card, Field, Loading, Modal } from '../../components/ui.jsx';
import { batchLabel } from './shared.jsx';
import { loadStudentBase } from './studentData.js';
import { TaskBody } from './StudentTasks.jsx';

function BatchChange({ current, onDone }) {
  const { profile } = useAuth();
  const opts = useLoad(async () => must(await supabase.rpc('public_batches')) || [], []);
  const [to, setTo] = useState('');
  const [why, setWhy] = useState('');
  const [st, setSt] = useState({ busy: false, err: '', ok: false });
  const send = async () => {
    if (!to) { setSt({ ...st, err: 'Choose the batch you want to move to.' }); return; }
    setSt({ busy: true, err: '', ok: false });
    const target = (opts.data || []).find((b) => b.id === to);
    const { error } = await supabase.from('inquiries').insert({
      kind: 'batch_change', student_id: profile.id, full_name: profile.full_name, email: profile.email, whatsapp: profile.whatsapp || profile.phone,
      interest: `Move from ${current?.name || '—'} to ${target?.name || '—'}`, message: why,
    });
    setSt({ busy: false, err: error ? error.message : '', ok: !error });
    if (!error) setTimeout(onDone, 1500);
  };
  if (opts.loading) return <Loading />;
  const choices = (opts.data || []).filter((b) => b.id !== current?.id);
  return (
    <div className="stack">
      <Field label="Move to" as="select" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Choose a batch…</option>
        {choices.map((b) => <option key={b.id} value={b.id} disabled={b.seats_left <= 0}>{batchLabel(b)} · {b.seats_left > 0 ? `${b.seats_left} seats left` : 'full'}</option>)}
      </Field>
      <Field label="Why do you want to change? (optional)" as="textarea" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} />
      <Alert kind="error">{st.err}</Alert>
      {st.ok ? <Alert kind="success">Request sent. Our team will confirm the change on WhatsApp.</Alert> : null}
      <Button busy={st.busy} onClick={send} disabled={st.ok}>Send request</Button>
    </div>
  );
}

export default function StudentOverview() {
  const { user, profile } = useAuth();
  const [change, setChange] = useState(null);
  const [doneNow, setDoneNow] = useState(null);
  const d = useLoad(async () => {
    const base = await loadStudentBase(user.id);
    const tasks = base.batchIds.length
      ? must(await supabase.from('daily_tasks').select('*').in('batch_id', base.batchIds).eq('task_date', todayIso()).order('sort').order('created_at')) : [];
    const ids = (tasks || []).map((t) => t.id);
    const done = ids.length ? must(await supabase.from('task_completions').select('task_id').eq('student_id', user.id).in('task_id', ids)) : [];
    return { ...base, todayTasks: tasks || [], done: new Set((done || []).map((x) => x.task_id)) };
  }, [user.id]);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const { enrollments, paid, batches, zoom, todayTasks } = d.data;
  const doneSet = doneNow || d.data.done;
  const toggle = async (t) => {
    const next = new Set(doneSet); const was = next.has(t.id);
    if (was) next.delete(t.id); else next.add(t.id);
    setDoneNow(next);
    const { error } = was ? await supabase.from('task_completions').delete().eq('task_id', t.id).eq('student_id', user.id)
      : await supabase.from('task_completions').insert({ task_id: t.id, student_id: user.id });
    if (error) setDoneNow(doneSet);
  };
  const today = todayIso();
  const dayOf = (b) => (b?.starts_on && b.starts_on <= today ? Math.round((Date.parse(today) - Date.parse(b.starts_on)) / 864e5) + 1 : 0);
  const pending = enrollments.filter((e) => e.status === 'pending' && !paid.some((p) => p.plan === e.plan));
  const first = (profile.full_name || '').split(' ')[0];

  return (
    <>
      <div className="page-head"><div><h1>Bonjour{first ? `, ${first}` : ''}!</h1><p>Your classes, tasks and course material in one place.</p></div></div>
      {pending.map((e) => (
        <Alert key={e.id} kind="warn">Your payment for {PLAN_INFO[e.plan].name} isn't finished. <Link to={`/enroll?plan=${e.plan}`} className="link">Complete payment</Link></Alert>
      ))}
      {!paid.length ? (
        <Card title="Start your course">
          <p>You're not enrolled in a course yet. Choose a phase to pick your batch and pay securely.</p>
          <div className="row">
            <Link to="/enroll?plan=p1" className="btn btn-primary">Phase 1 – Grammar</Link>
            <Link to="/enroll?plan=p2" className="btn btn-outline">Phase 2 – Practice</Link>
            <Link to="/enroll?plan=p3" className="btn btn-outline">Phase 3 – 1:1 with Kohli</Link>
          </div>
          <p className="muted small">Not sure where to start? <Link to="/consultation" className="link">Book a 1:1 consultation</Link></p>
        </Card>
      ) : null}
      {paid.map((e) => {
        const b = batches[e.batch_id];
        const z = zoom[e.batch_id] || {};
        const n = todayTasks.filter((t) => t.batch_id === e.batch_id).length;
        const day = dayOf(b);
        return (
          <div key={e.id} className="grid-2">
            <div className="zoom-card">
              <p className="eyebrow" style={{ color: '#A9C8F5' }}>Next live class · Zoom</p>
              <h2 style={{ fontSize: 24 }}>{b ? batchLabel(b) : 'Your batch'}</h2>
              <p className="muted">{b?.days}{z.next_class_note ? ` · ${z.next_class_note}` : ''}</p>
              {z.zoom_link ? <a className="btn btn-primary btn-lg" href={z.zoom_link} target="_blank" rel="noopener noreferrer" style={{ alignSelf: 'flex-start' }}>Join Zoom class</a> : <p className="muted">Your tutor will add the Zoom link here soon.</p>}
              {z.meeting_id || z.passcode ? <p className="muted small">{z.meeting_id ? `Meeting ID: ${z.meeting_id}` : ''}{z.meeting_id && z.passcode ? ' · ' : ''}{z.passcode ? `Passcode: ${z.passcode}` : ''}</p> : null}
            </div>
            <Card title={PLAN_INFO[e.plan].name}>
              <div className="row"><Badge tone="green">Paid</Badge><span className="muted small">Enrolled {new Date(e.paid_at || e.created_at).toLocaleDateString('en-CA')}</span></div>
              <p>{day ? `Day ${day} of your course · ` : b?.starts_on ? `Starts ${longDate(b.starts_on)} · ` : ''}{n ? `${n} task${n > 1 ? 's' : ''} today.` : 'No tasks for today yet.'}</p>
              <div className="row">
                <Link to="/portal/tasks" className="btn btn-dark">Open daily tasks</Link>
                <Link to="/portal/library" className="btn btn-outline">Course library</Link>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setChange(b || {})} style={{ alignSelf: 'flex-start' }}>Request a batch change</Button>
            </Card>
          </div>
        );
      })}
      {paid.length ? (
        <Card title={`Today's tasks · ${longDate(today)}`} actions={<Link to="/portal/tasks" className="btn btn-outline btn-sm">Open calendar</Link>} id="dailycard">
          {paid.map((e) => dayOf(batches[e.batch_id]) ? <p key={e.id} className="small" style={{ fontWeight: 800, color: 'var(--text)' }}>{batches[e.batch_id].name}: day {dayOf(batches[e.batch_id])} of your course</p> : null)}
          <div className="row"><div className="progress" style={{ flex: '1 1 160px' }} aria-label={`${todayTasks.filter((t) => doneSet.has(t.id)).length} of ${todayTasks.length} done`}><i style={{ width: `${todayTasks.length ? (todayTasks.filter((t) => doneSet.has(t.id)).length / todayTasks.length) * 100 : 0}%` }} /></div><b className="small">{todayTasks.filter((t) => doneSet.has(t.id)).length} of {todayTasks.length} done</b></div>
          {todayTasks.length ? todayTasks.map((t) => {
            const k = TASK_KINDS[t.kind] || TASK_KINDS.other; const isDone = doneSet.has(t.id);
            return (
              <div key={t.id} className={`task${isDone ? ' is-done' : ''}`}>
                <button type="button" role="checkbox" aria-checked={isDone ? 'true' : 'false'} aria-label={`Mark done: ${t.title}`} className="task-check" onClick={() => toggle(t)}>{isDone ? '✓' : ''}</button>
                <div className="stack" style={{ gap: 8 }}><div><span className="badge" style={{ background: k.bg, color: k.fg }}>{t.label || k.label}</span><p className="task-title" style={{ marginTop: 4 }}>{t.title}</p></div><TaskBody t={t} /></div>
              </div>
            );
          }) : <p className="muted">No tasks for today yet. Your tutor posts them here.</p>}
        </Card>
      ) : null}
      <Modal open={!!change} title="Request a batch change" onClose={() => setChange(null)}>
        {change ? <BatchChange current={change} onDone={() => setChange(null)} /> : null}
      </Modal>
    </>
  );
}
