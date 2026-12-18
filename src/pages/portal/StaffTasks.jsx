import React, { useMemo, useState } from 'react';
import { supabase, uploadPdf } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { TASK_KINDS, longDate, todayIso, ytId } from '../../lib/format.js';
import { Alert, Button, Card, Check, ConfirmButton, Empty, Field, Flash, Loading, Modal, useFlash } from '../../components/ui.jsx';
import MonthCalendar from '../../components/MonthCalendar.jsx';
import { TaskBody } from './StudentTasks.jsx';
import { BatchPicker, NoBatches, PageHead, useBatchChoice, useStaffBatches } from './shared.jsx';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

function TaskForm({ date, batch, postable, onDone, editing }) {
  const { profile } = useAuth();
  const [f, setF] = useState(editing ? { title: editing.title, kind: editing.kind, label: editing.label || '', video_url: editing.video_url || '', note: editing.note || '', task_date: editing.task_date } : { title: '', kind: 'pdf', label: '', video_url: '', note: '', task_date: date });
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
        const { error } = await supabase.from('daily_tasks').update({ title: f.title.trim(), kind: f.kind, label: f.label.trim(), note: f.note.trim(), task_date: f.task_date, video_url: f.video_url.trim() || null, file_path: path }).eq('id', editing.id);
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
          file_path: path, video_url: f.video_url.trim() || null, created_by: profile.id,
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

export default function StaffTasks() {
  const { can, isAdmin } = useAuth();
  const all = useStaffBatches();
  const postable = useMemo(() => (all.data || []).filter((b) => can('tasks', b.id)), [all.data, can]);
  const [batch, choose] = useBatchChoice(all.data);
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [msg, flash] = useFlash();
  const d = useLoad(async () => {
    if (!batch) return null;
    const tasks = must(await supabase.from('daily_tasks').select('*').eq('batch_id', batch.id).order('task_date').order('sort').order('created_at')) || [];
    const who = [...new Set(tasks.map((t) => t.created_by).filter(Boolean))];
    const people = who.length ? must(await supabase.from('profiles').select('id,full_name,role').in('id', who)) : [];
    return { tasks, people: Object.fromEntries((people || []).map((p) => [p.id, p])) };
  }, [batch?.id]);
  const byDay = useMemo(() => { const m = {}; (d.data?.tasks || []).forEach((t) => { (m[t.task_date] = m[t.task_date] || []).push(t); }); return m; }, [d.data]);
  if (all.loading && !all.data) return <Loading />;
  if (all.error) return <Alert kind="error">{all.error}</Alert>;
  if (!all.data.length) return <><PageHead title="Daily tasks" /><NoBatches /></>;
  const editable = batch && can('tasks', batch.id);
  const list = byDay[day] || [];
  const del = async (t) => {
    const { error } = await supabase.from('daily_tasks').delete().eq('id', t.id);
    if (error) return flash('error', error.message);
    if (t.file_path) await supabase.storage.from('materials').remove([t.file_path]);
    flash('success', 'Task removed.'); d.reload();
  };
  return (
    <>
      <PageHead title="Daily tasks" sub={isAdmin ? 'Post PDFs and YouTube videos for one batch or several at once. Each batch only sees its own tasks.' : 'Post PDFs and YouTube videos for your batch. Only your batch\u2019s students see them.'}>
        <BatchPicker batches={all.data} batch={batch} onChange={choose} />
      </PageHead>
      <Flash msg={msg} />
      {!editable ? <Alert kind="info">You can view this batch's tasks. Ask a main admin if you need to post tasks.</Alert> : null}
      <div className="split cal-wide">
        <Card className="cal-card">
          <MonthCalendar month={month} onMonth={setMonth} selected={day} onSelect={setDay}
            info={(iso) => byDay[iso] ? { sub: `${byDay[iso].length} task${byDay[iso].length > 1 ? 's' : ''}`, tone: 'blue', label: `${longDate(iso)}, ${byDay[iso].length} tasks` } : { label: `${longDate(iso)}, no tasks` }} />
        </Card>
        <Card title={`${longDate(day)}${day === today ? ' · today' : ''}`} actions={editable ? <Button size="sm" onClick={() => setAdding(true)}>+ Add task</Button> : null}>
          {d.loading && !d.data ? <Loading /> : list.length ? list.map((t) => {
            const k = TASK_KINDS[t.kind] || TASK_KINDS.other;
            const by = d.data.people[t.created_by];
            return (
              <div key={t.id} className="item">
                <div className="item-top">
                  <div style={{ minWidth: 0 }}><span className="badge" style={{ background: k.bg, color: k.fg }}>{t.label || k.label}</span><p className="item-title" style={{ marginTop: 4 }}>{t.title}</p>{by ? <p className="item-sub">Posted by {by.full_name}{by.role === 'admin' ? ' (admin)' : ''}</p> : null}</div>
                  {editable ? <div className="row"><Button variant="outline" size="sm" onClick={() => setEditing(t)}>Edit</Button><ConfirmButton onConfirm={() => del(t)}>Remove</ConfirmButton></div> : null}
                </div>
                <TaskBody t={t} />
              </div>
            );
          }) : <Empty title="No tasks on this day">{editable ? 'Use “Add task” to post a PDF or a YouTube video.' : ''}</Empty>}
        </Card>
      </div>
      <Modal open={!!editing} title="Edit task" onClose={() => setEditing(null)} wide>
        {editing && batch ? <TaskForm date={editing.task_date} batch={batch} postable={[]} editing={editing} onDone={(m) => { setEditing(null); flash('success', m); d.reload(); }} /> : null}
      </Modal>
      <Modal open={adding} title={`Add a task · ${batch?.name || ''}`} onClose={() => setAdding(false)} wide>
        {adding && batch ? <TaskForm date={day} batch={batch} postable={postable} onDone={(m) => { setAdding(false); flash('success', m); d.reload(); }} /> : null}
      </Modal>
    </>
  );
}
