import React, { useMemo, useState } from 'react';
import { supabase, uploadPdf } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { TASK_KINDS, longDate, todayIso, ytId } from '../../lib/format.js';
import { Alert, Button, Check, Field, Modal } from '../../components/ui.jsx';
import ProtoCalendar, { longLabel } from '../proto/Calendar.jsx';
import { progressFor } from '../../lib/progress.js';
import { TaskBody } from './StudentTasks.jsx';
import { useBatchChoice, useStaffBatches } from './shared.jsx';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

function TaskForm({ date, batch, postable, onDone, editing }) {
  const { profile } = useAuth();
  const [f, setF] = useState(editing ? { title: editing.title, kind: editing.kind, label: editing.label || '', video_url: editing.video_url || '', note: editing.note || '', task_date: editing.task_date, hw: !!editing.needs_submission } : { title: '', kind: 'pdf', label: '', video_url: '', note: '', task_date: date, hw: false });
  const [file, setFile] = useState(null);
  const [targets, setTargets] = useState(new Set([batch.id]));
  const [st, setSt] = useState({ busy: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const needsFile = f.kind !== 'video';
  const save = async () => {
    if (!f.title.trim()) return setSt({ busy: false, err: 'Give the task a title' });
    if (!f.task_date) return setSt({ busy: false, err: 'Pick a date' });
    if (f.kind === 'video' && !ytId(f.video_url)) return setSt({ busy: false, err: 'Paste a YouTube link (youtube.com/watch?v=… or youtu.be/…)' });
    if (needsFile && !file && !f.video_url.trim() && !(editing && editing.file_path)) return setSt({ busy: false, err: 'Choose a PDF (or paste a link)' });
    if (!targets.size) return setSt({ busy: false, err: 'Choose at least one batch' });
    setSt({ busy: true, err: '' });
    if (editing) {
      try {
        let path = editing.file_path;
        if (needsFile && file) path = await uploadPdf(`tasks/${editing.batch_id}/${uid()}.pdf`, file);
        if (!needsFile) path = null;
        const { error } = await supabase.from('daily_tasks').update({ title: f.title.trim(), kind: f.kind, label: f.label.trim(), note: f.note.trim(), task_date: f.task_date, video_url: f.video_url.trim() || null, file_path: path, needs_submission: f.hw }).eq('id', editing.id);
        if (error) throw new Error(error.message);
        if (editing.file_path && editing.file_path !== path) await supabase.storage.from('materials').remove([editing.file_path]);
        onDone('Task updated.');
      } catch (e) { setSt({ busy: false, err: e.message }); }
      return;
    }
    try {
      for (const b of targets) {
        const id = uid();
        let path = null;
        if (needsFile && file) path = await uploadPdf(`tasks/${b}/${id}.pdf`, file);
        const { error } = await supabase.from('daily_tasks').insert({
          id, batch_id: b, task_date: f.task_date, title: f.title.trim(), kind: f.kind, label: f.label.trim(), note: f.note.trim(),
          file_path: path, video_url: f.video_url.trim() || null, created_by: profile.id, needs_submission: f.hw,
        });
        if (error) { if (path) await supabase.storage.from('materials').remove([path]); throw new Error(error.message); }
      }
      onDone(`Task posted to ${targets.size} batch${targets.size > 1 ? 'es' : ''} for ${longDate(f.task_date)}.`);
    } catch (e) { setSt({ busy: false, err: e.message }); }
  };
  return (
    <div className="stack">
      <div className="form-grid">
        <Field label="Title" value={f.title} onChange={set('title')} placeholder="e.g. Revise Lesson 5: Negation" maxLength={200} />
        <Field label="Type" as="select" value={f.kind} onChange={set('kind')}>
          {Object.entries(TASK_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Field>
        <Field label="Tag shown to students (optional)" value={f.label} onChange={set('label')} maxLength={40} placeholder={TASK_KINDS[f.kind]?.label} />
        <Field label="Date" type="date" value={f.task_date} onChange={set('task_date')} />
      </div>
      {f.kind === 'video'
        ? <Field label="YouTube link" type="url" value={f.video_url} onChange={set('video_url')} placeholder="https://youtu.be/…" />
        : <Field label={editing?.file_path ? 'Replace PDF (optional)' : 'PDF file'} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} hint="Up to 25 MB. Only students of the chosen batches can open it." />}
      <Field label="Instructions for students (optional)" as="textarea" value={f.note} onChange={set('note')} maxLength={1000} />
      <Check checked={f.hw} onChange={(v) => setF({ ...f, hw: v })}>Students hand in homework for this task (PDF, photos, voice or typed answer)</Check>
      {!editing && postable.length > 1 ? (
        <div className="stack" style={{ gap: 6 }}>
          <p style={{ fontWeight: 800 }}>Post to these batches</p>
          <div className="chips">{postable.map((b) => <Check key={b.id} checked={targets.has(b.id)} onChange={(v) => { const n = new Set(targets); if (v) n.add(b.id); else n.delete(b.id); setTargets(n); }}>{b.name}</Check>)}</div>
        </div>
      ) : null}
      <Alert kind="error">{st.err}</Alert>
      <Button busy={st.busy} onClick={save} style={{ alignSelf: 'flex-start' }}>{editing ? 'Save changes' : 'Post task'}</Button>
    </div>
  );
}

const card = { background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' };
const KIND_UI = { pdf: ['REVISION PDF', '#EAF1FC', '#2B4C8C'], video: ['YOUTUBE VIDEO', '#FBEAEB', '#C92636'], article: ['FRENCH ARTICLE', '#FFF4E0', '#8A5300'], exercise: ['EXERCISE', '#E6F4EA', '#1E7A3C'], other: ['TASK', '#F1F4F9', '#415276'] };
const COURSE_DAYS = { p1: 122, p2: 46, all: 122 };

export default function StaffTasks() {
  const { can, isAdmin } = useAuth();
  const all = useStaffBatches();
  const postable = useMemo(() => (all.data || []).filter((b) => can('tasks', b.id)), [all.data, can]);
  const [batch] = useBatchChoice(all.data);
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const flash = (kind, text) => setMsg({ text, ok: kind !== 'error' });
  const d = useLoad(async () => {
    if (!batch) return null;
    const tasks = must(await supabase.from('daily_tasks').select('*').eq('batch_id', batch.id).order('task_date').order('sort').order('created_at')) || [];
    const who = [...new Set(tasks.map((t) => t.created_by).filter(Boolean))];
    const people = who.length ? must(await supabase.from('profiles').select('id,full_name,role').in('id', who)) : [];
    const roster = (isAdmin || can('roster', batch.id)) ? (await supabase.rpc('batch_roster', { p_batch: batch.id })).data || [] : [];
    const ids = tasks.map((t) => t.id);
    const comp = ids.length && roster.length ? must(await supabase.from('task_completions').select('task_id,student_id').in('task_id', ids)) || [] : [];
    return { tasks, people: Object.fromEntries((people || []).map((p) => [p.id, p])), roster, comp };
  }, [batch?.id]);
  const byDay = useMemo(() => { const m = {}; (d.data?.tasks || []).forEach((t) => { (m[t.task_date] = m[t.task_date] || []).push(t); }); return m; }, [d.data]);
  const prog = useMemo(() => (d.data ? d.data.roster.map((s) => ({ s, p: progressFor(d.data.tasks, new Set(d.data.comp.filter((c) => c.student_id === s.student_id).map((c) => c.task_id))) })) : []), [d.data]);
  if (all.loading && !all.data) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  if (all.error) return <p role="alert" style={{ color: '#B3261E', fontWeight: 700 }}>{all.error}</p>;
  if (!all.data.length || !batch) return <p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>You are not assigned to a batch yet. Ask a main admin to add you to one in Team &amp; access.</p>;
  const editable = can('tasks', batch.id);
  const list = byDay[day] || [];
  const start = batch.starts_on || null;
  const nDays = COURSE_DAYS[batch.course] || 122;
  const idx = start ? Math.round((Date.parse(day) - Date.parse(start)) / 864e5) : -1;
  const del = async (t) => {
    if (!window.confirm(`Remove "${t.title}"?`)) return;
    const { error } = await supabase.from('daily_tasks').delete().eq('id', t.id);
    if (error) return flash('error', error.message);
    if (t.file_path) await supabase.storage.from('materials').remove([t.file_path]);
    flash('success', 'Task removed.'); d.reload();
  };
  const setStart = async (v) => {
    const { error } = await supabase.from('batches').update({ starts_on: v || null }).eq('id', batch.id);
    if (error) flash('error', error.message); else { flash('success', 'Course start date saved.'); all.reload(); }
  };
  const endIso = start ? new Date(Date.parse(start) + (nDays - 1) * 864e5).toISOString().slice(0, 10) : '';
  const due = (d.data?.tasks || []).filter((t) => t.task_date <= today).length;
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <p style={{ color: '#415276' }}>{isAdmin ? 'Plan the tasks for each day of the course: PDFs, YouTube videos and exercises. Every student of the batch sees them and ticks them off; their progress appears below.' : 'Post PDFs and YouTube videos for your batch. Only your batch’s students see them; their progress appears below.'}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800' }}>Course start date<input type="date" value={start || ''} disabled={!isAdmin} onChange={(e) => setStart(e.target.value)} style={{ fontSize: '16px', padding: '11px 12px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit' }} /></label>
        <p style={{ color: '#5C677E', fontSize: '14px', fontWeight: '700', paddingBottom: '12px' }}>{start ? `${batch.name} runs ${longDate(start)} to ${longDate(endIso)} (${nDays} days)` : `${batch.name}: no start date yet (days aren't numbered)`}</p>
      </div>
      {msg.text ? <p role={msg.ok ? 'status' : 'alert'} style={{ color: msg.ok ? '#1E7A3C' : '#B3261E', fontWeight: '700' }}>{msg.text}</p> : null}
      {!editable ? <p style={{ background: '#EAF1FC', color: '#2B4C8C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>You can view this batch's tasks. Ask a main admin if you need to post tasks.</p> : null}
      <div className="pk-calwrap" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: '20px', alignItems: 'start' }}>
        <div style={card}>
          <ProtoCalendar month={month} setMonth={setMonth} sel={day} onPick={setDay} tasksOn={(iso) => byDay[iso] || []} doneOf={() => false} start={null} days={0} mode="admin" />
        </div>
        <div style={card} id="dayeditor">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><p style={{ fontWeight: '800', fontSize: '19px' }}>{longLabel(day)}{start && idx >= 0 && idx < nDays ? ` · Day ${idx + 1}` : ''}</p><span style={{ fontSize: '12px', fontWeight: '800', color: list.length ? '#2B4C8C' : '#5C677E' }}>{list.length ? `${list.length} TASK${list.length > 1 ? 'S' : ''} POSTED` : 'NO TASKS YET'}</span></div>
          {d.loading && !d.data ? <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p> : null}
          {!list.length && d.data ? <p style={{ color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '14px' }}>No tasks on this day.{editable ? ' Use “+ Add task” to post a PDF or a YouTube video.' : ''}</p> : null}
          {list.map((t, i) => {
            const ui = KIND_UI[t.kind] || KIND_UI.other; const by = d.data.people[t.created_by];
            return (
              <div key={t.id} className="pk-etask" data-task={t.title} style={{ border: '1px solid #E2E6EE', borderRadius: '14px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#F7F9FC' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <p style={{ fontWeight: '800', color: '#2B4C8C', fontSize: '13px' }}>TASK {i + 1}</p>
                  <span className="pk-tinyup" style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.06em', padding: '3px 8px', borderRadius: '999px', background: ui[1], color: ui[2] }}>{(String(t.label || '').trim() || ui[0]).toUpperCase()}</span>
                </div>
                <p className="pk-etitle" style={{ fontWeight: '800', overflowWrap: 'anywhere' }}>{t.title}</p>
                {t.note ? <p style={{ fontSize: '14px', color: '#415276', overflowWrap: 'anywhere' }}>{t.note}</p> : null}
                <p style={{ fontSize: '13px', color: '#5C677E' }}>{t.file_path ? 'PDF attached' : t.kind === 'video' ? `YouTube: ${t.video_url}` : t.video_url ? `Link: ${t.video_url}` : 'No file yet'}{by ? ` · Posted by ${by.full_name}${by.role === 'admin' ? ' (admin)' : ''}` : ''}{t.needs_submission ? ' · Students hand in homework' : ''}</p>
                {editable ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}><button type="button" onClick={() => setEditing(t)} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>Edit</button><button type="button" onClick={() => del(t)} style={{ cursor: 'pointer', background: 'transparent', border: '0', color: '#C92636', fontWeight: '800', padding: '10px 8px', minHeight: '44px' }}>Remove</button></div> : null}
              </div>
            );
          })}
          {editable ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}><button type="button" onClick={() => setAdding(true)} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '12px 18px', borderRadius: '12px', minHeight: '46px' }}>+ Add task</button></div> : null}
        </div>
      </div>
      {(isAdmin || can('roster', batch.id)) ? (
        <div style={{ ...card }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><h3 style={{ fontSize: '20px' }}>Student progress · {batch.name}</h3><span style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>Tasks due so far: {due} per student</span></div>
          {!prog.length ? <p style={{ color: '#5C677E' }}>No students in this batch yet.</p> : (
            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead><tr style={{ textAlign: 'left', color: '#5C677E', fontSize: '12px', letterSpacing: '0.04em' }}><th style={{ padding: '8px' }}>STUDENT</th><th style={{ padding: '8px' }}>TODAY</th><th style={{ padding: '8px' }}>THIS WEEK</th><th style={{ padding: '8px', minWidth: '160px' }}>OVERALL</th><th style={{ padding: '8px' }}>STREAK</th><th style={{ padding: '8px' }}>LAST 14 DAYS</th></tr></thead>
                <tbody>
                  {prog.map(({ s, p }) => (
                    <tr key={s.student_id} style={{ borderTop: '1px solid #E2E6EE' }}>
                      <td style={{ padding: '10px 8px', fontWeight: '800' }}>{s.full_name || s.email}<span style={{ display: 'block', fontSize: '12px', color: '#5C677E', fontWeight: '600' }}>{s.email}</span></td>
                      <td style={{ padding: '10px 8px', fontWeight: '800', color: p.today !== '0/0' && p.today.split('/')[0] === p.today.split('/')[1] ? '#1E7A3C' : '#0E2350' }}>{p.today}</td>
                      <td style={{ padding: '10px 8px' }}>{p.week}</td>
                      <td style={{ padding: '10px 8px' }}><div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ flex: '1', height: '8px', background: '#E2E6EE', borderRadius: '4px', overflow: 'hidden' }}><div style={{ height: '8px', width: `${p.pct}%`, background: p.pct >= 75 ? '#1E8E3E' : p.pct >= 40 ? '#2B4C8C' : '#C92636' }} /></div><b>{p.pct}%</b></div></td>
                      <td style={{ padding: '10px 8px' }}>{p.streak} d</td>
                      <td style={{ padding: '10px 8px' }}><div style={{ display: 'flex', gap: '2px' }}>{p.strip.map((x) => <i key={x.d} title={x.title} style={{ width: '10px', height: '18px', borderRadius: '3px', background: x.color }} />)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
      <Modal open={!!editing} title="Edit task" onClose={() => setEditing(null)} wide>
        {editing && batch ? <TaskForm date={editing.task_date} batch={batch} postable={[]} editing={editing} onDone={(m) => { setEditing(null); flash('success', m); d.reload(); }} /> : null}
      </Modal>
      <Modal open={adding} title={`Add a task · ${batch?.name || ''}`} onClose={() => setAdding(false)} wide>
        {adding && batch ? <TaskForm date={day} batch={batch} postable={postable} onDone={(m) => { setAdding(false); flash('success', m); d.reload(); }} /> : null}
      </Modal>
    </section>
  );
}
