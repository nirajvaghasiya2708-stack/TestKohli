import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, addMinutes, fmtClock, waLink } from '../../lib/format.js';
import { progressFor } from '../../lib/progress.js';
import { Alert, Badge, Button, Card, Check, ConfirmButton, Empty, Field, Flash, Loading, Modal, Switch, useFlash } from '../../components/ui.jsx';
import { BatchPicker, NoBatches, PageHead, batchLabel, useBatchChoice, useStaffBatches } from './shared.jsx';

const EMPTY = { name: '', start_time: '18:00', duration_min: 120, days: 'Mon · Wed · Fri', seats: 10, course: 'all', starts_on: '', active: true };

function BatchForm({ initial, onSaved, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...initial, start_time: (initial?.start_time || EMPTY.start_time).slice(0, 5), starts_on: initial?.starts_on || '' });
  const [st, setSt] = useState({ busy: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.name.trim()) return setSt({ busy: false, err: 'Give the batch a name' });
    const seats = Number(f.seats); const dur = Number(f.duration_min);
    if (!(seats >= 1 && seats <= 100)) return setSt({ busy: false, err: 'Seats must be between 1 and 100' });
    if (!(dur >= 15 && dur <= 480)) return setSt({ busy: false, err: 'Class length must be between 15 and 480 minutes' });
    setSt({ busy: true, err: '' });
    const row = { name: f.name.trim(), start_time: f.start_time, duration_min: dur, days: f.days.trim() || 'Mon · Wed · Fri', seats, course: f.course, starts_on: f.starts_on || null, active: !!f.active };
    let res;
    if (initial?.id) res = await supabase.from('batches').update(row).eq('id', initial.id).select().single();
    else {
      res = await supabase.from('batches').insert(row).select().single();
      if (!res.error) await supabase.from('batch_private').insert({ batch_id: res.data.id });
    }
    if (res.error) return setSt({ busy: false, err: res.error.message });
    onSaved(res.data);
  };
  return (
    <div className="stack">
      <div className="form-grid">
        <Field label="Batch name" value={f.name} onChange={set('name')} placeholder="e.g. Weekend batch" maxLength={60} />
        <Field label="Start time (Toronto)" type="time" step="900" value={f.start_time} onChange={set('start_time')} hint={`Ends at ${fmtClock(addMinutes(f.start_time || '00:00', Number(f.duration_min) || 0))}`} />
        <Field label="Class length (minutes)" type="number" min="15" max="480" value={f.duration_min} onChange={set('duration_min')} />
        <Field label="Class days" value={f.days} onChange={set('days')} placeholder="Mon · Wed · Fri" />
        <Field label="Seats" type="number" min="1" max="100" value={f.seats} onChange={set('seats')} />
        <Field label="Course" as="select" value={f.course} onChange={set('course')}>
          <option value="all">Phase 1 and Phase 2</option><option value="p1">Phase 1 only</option><option value="p2">Phase 2 only</option>
        </Field>
        <Field label="Course starts on (optional)" type="date" value={f.starts_on} onChange={set('starts_on')} />
      </div>
      <div className="row"><Switch checked={!!f.active} onChange={(v) => setF({ ...f, active: v })} label="Open for new students" /><span style={{ fontWeight: 700 }}>{f.active ? 'Open for new students' : 'Closed (hidden at checkout)'}</span></div>
      <Alert kind="error">{st.err}</Alert>
      <div className="row"><Button busy={st.busy} onClick={save}>Save batch</Button><Button variant="outline" onClick={onCancel}>Cancel</Button></div>
    </div>
  );
}

function Zoom({ batch, canEdit }) {
  const [z, setZ] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, flash] = useFlash();
  useEffect(() => {
    let alive = true;
    supabase.from('batch_private').select('*').eq('batch_id', batch.id).maybeSingle().then(({ data }) => alive && setZ(data || { batch_id: batch.id, zoom_link: '', meeting_id: '', passcode: '', next_class_note: '' }));
    return () => { alive = false; };
  }, [batch.id]);
  if (!z) return <Loading />;
  const set = (k) => (e) => setZ({ ...z, [k]: e.target.value });
  const save = async () => {
    if (z.zoom_link && !/^https:\/\//.test(z.zoom_link)) return flash('error', 'The Zoom link should start with https://');
    setBusy(true);
    const { error } = await supabase.from('batch_private').upsert({ batch_id: batch.id, zoom_link: z.zoom_link.trim(), meeting_id: z.meeting_id.trim(), passcode: z.passcode.trim(), next_class_note: z.next_class_note.trim() }, { onConflict: 'batch_id' });
    setBusy(false);
    flash(error ? 'error' : 'success', error ? error.message : 'Zoom details saved. Students of this batch see them now.');
  };
  return (
    <Card title="Zoom class">
      <div className="form-grid">
        <Field label="Zoom link" type="url" value={z.zoom_link} onChange={set('zoom_link')} placeholder="https://us02web.zoom.us/j/…" disabled={!canEdit} />
        <Field label="Meeting ID" value={z.meeting_id} onChange={set('meeting_id')} disabled={!canEdit} />
        <Field label="Passcode" value={z.passcode} onChange={set('passcode')} disabled={!canEdit} />
        <Field label="Note for students" value={z.next_class_note} onChange={set('next_class_note')} placeholder="e.g. No class on Dec 25" disabled={!canEdit} />
      </div>
      <Flash msg={msg} />
      {canEdit ? <Button busy={busy} onClick={save} style={{ alignSelf: 'flex-start' }}>Save Zoom details</Button> : <p className="muted small">Only a main admin can change this batch's Zoom link.</p>}
    </Card>
  );
}

function Roster({ batch }) {
  const d = useLoad(async () => {
    const [roster, tasks] = await Promise.all([
      supabase.rpc('batch_roster', { p_batch: batch.id }).then(must),
      supabase.from('daily_tasks').select('id,task_date').eq('batch_id', batch.id).then(must),
    ]);
    const ids = (tasks || []).map((t) => t.id);
    const comp = ids.length ? must(await supabase.from('task_completions').select('task_id,student_id').in('task_id', ids)) : [];
    return { roster: roster || [], tasks: tasks || [], comp: comp || [] };
  }, [batch.id]);
  const rows = useMemo(() => (d.data ? d.data.roster.map((s) => ({ s, p: progressFor(d.data.tasks, new Set(d.data.comp.filter((c) => c.student_id === s.student_id).map((c) => c.task_id))) })) : []), [d.data]);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.p.pct, 0) / rows.length) : 0;
  return (
    <Card title={`Students & daily-task progress · ${batch.name}`}>
      {rows.length ? <p style={{ fontWeight: 700, color: 'var(--text)' }}>{rows.length} student{rows.length === 1 ? '' : 's'} · class average {avg}% · {rows.filter((r) => r.p.today.split('/')[0] === r.p.today.split('/')[1] && r.p.today !== '0/0').length} finished today's tasks</p> : <Empty title="No students yet">Students appear here after they pay for this batch.</Empty>}
      <div className="grid-3">
        {rows.map(({ s, p }) => (
          <div key={s.student_id} className="item">
            <div className="item-top"><div style={{ minWidth: 0 }}><p className="item-title">{s.full_name || s.email}</p><p className="item-sub">{PLAN_INFO[s.plan]?.short} · {s.email}</p></div><Badge tone={p.flag[1]}>{p.flag[0]}</Badge></div>
            <div><div className="row-between small" style={{ fontWeight: 800, color: 'var(--text)' }}><span>Tasks done</span><span>{p.pct}%</span></div><div className="progress"><i style={{ width: `${p.pct}%`, background: p.pct >= 75 ? '#1E8E3E' : p.pct >= 40 ? '#2B4C8C' : '#C92636' }} /></div></div>
            <div className="kv"><div><span>TODAY</span><b>{p.today}</b></div><div><span>THIS WEEK</span><b>{p.week}</b></div><div><span>STREAK</span><b>{p.streak} d</b></div></div>
            <div><p className="small muted" style={{ fontWeight: 800 }}>LAST 14 DAYS</p><div className="strip">{p.strip.map((x) => <i key={x.d} title={x.title} style={{ background: x.color }} />)}</div></div>
            <div className="row">
              {s.whatsapp || s.phone ? <a className="btn btn-outline btn-sm" href={waLink(s.whatsapp || s.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
              <a className="btn btn-outline btn-sm" href={`mailto:${s.email}`}>Email</a>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Tutors({ batch }) {
  const d = useLoad(async () => {
    const [tutors, links] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email').eq('role', 'tutor').order('full_name').then(must),
      supabase.from('batch_tutors').select('*').eq('batch_id', batch.id).then(must),
    ]);
    return { tutors: tutors || [], on: new Set((links || []).map((l) => l.tutor_id)) };
  }, [batch.id]);
  const [msg, flash] = useFlash();
  if (d.loading && !d.data) return <Loading />;
  const toggle = async (t, v) => {
    const { error } = v ? await supabase.from('batch_tutors').insert({ batch_id: batch.id, tutor_id: t.id }) : await supabase.from('batch_tutors').delete().eq('batch_id', batch.id).eq('tutor_id', t.id);
    if (error) flash('error', error.message); else { flash('success', v ? `${t.full_name} now teaches ${batch.name}.` : `${t.full_name} removed from ${batch.name}.`); d.reload(); }
  };
  return (
    <Card title={`Tutors of ${batch.name}`}>
      {d.data.tutors.length ? <div className="chips">{d.data.tutors.map((t) => <Check key={t.id} checked={d.data.on.has(t.id)} onChange={(v) => toggle(t, v)}>{t.full_name || t.email}</Check>)}</div>
        : <p className="muted">No tutors yet. Add tutors in Team & access.</p>}
      <p className="muted small">A tutor only sees the batches ticked here: their students, daily tasks, lesson locks and Zoom link.</p>
      <Flash msg={msg} />
    </Card>
  );
}

export default function StaffBatches() {
  const { isAdmin, can } = useAuth();
  const list = useStaffBatches();
  const seats = useLoad(async () => Object.fromEntries((must(await supabase.rpc('public_batches')) || []).map((b) => [b.id, b])), []);
  const [batch, choose] = useBatchChoice(list.data);
  const [form, setForm] = useState(null);
  const [msg, flash] = useFlash();
  if (list.loading && !list.data) return <Loading />;
  if (list.error) return <Alert kind="error">{list.error}</Alert>;
  const batches = list.data;
  const remove = async (b) => {
    if ((seats.data?.[b.id]?.taken || 0) > 0) { flash('error', `${b.name} still has students. Move them to another batch first, or edit the batch and close it.`); return; }
    const { error } = await supabase.from('batches').delete().eq('id', b.id);
    if (error) flash('error', error.message); else { flash('success', `${b.name} deleted.`); list.reload(); seats.reload(); }
  };
  return (
    <>
      <PageHead title={isAdmin ? 'Batches & tutors' : 'My batches'} sub={isAdmin ? 'Add batches, set seats and class times, and choose which tutor teaches each batch.' : 'Your students, their daily-task progress and your Zoom link.'}>
        {isAdmin ? <Button onClick={() => setForm({})}>+ Add a batch</Button> : null}
      </PageHead>
      <Flash msg={msg} />
      {!batches.length ? <NoBatches /> : (
        <>
          <div className="grid-3">
            {batches.map((b) => {
              const s = seats.data?.[b.id];
              const taken = s ? s.taken : 0;
              return (
                <button key={b.id} type="button" className="choice" aria-pressed={batch?.id === b.id ? 'true' : 'false'} onClick={() => choose(b.id)}>
                  <span className="row-between"><span className="choice-title">{b.name}</span>{b.active ? <Badge tone={taken >= b.seats ? 'red' : 'green'}>{taken >= b.seats ? 'Full' : `${b.seats - taken} left`}</Badge> : <Badge tone="grey">Closed</Badge>}</span>
                  <span>{fmtClock(b.start_time)} – {fmtClock(addMinutes(b.start_time, b.duration_min))} ET · {b.days}</span>
                  <span className="seatbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (taken / b.seats) * 100)}%` }} /></span>
                  <span className="small muted">{taken} of {b.seats} seats taken</span>
                </button>
              );
            })}
          </div>
          {batch ? (
            <>
              <div className="row-between">
                <h2 style={{ fontSize: 22 }}>{batchLabel(batch)}</h2>
                {isAdmin ? <div className="row"><Button variant="outline" size="sm" onClick={() => setForm(batch)}>Edit batch</Button><ConfirmButton confirmText="Yes, delete batch" onConfirm={() => remove(batch)}>Delete</ConfirmButton></div> : null}
              </div>
              {isAdmin ? <Tutors batch={batch} /> : null}
              {can('roster', batch.id) ? <Roster batch={batch} /> : <Alert kind="info">Ask a main admin if you need to see this batch's student list.</Alert>}
              <Zoom batch={batch} canEdit={can('zoom', batch.id)} />
            </>
          ) : null}
        </>
      )}
      <Modal open={!!form} title={form?.id ? `Edit ${form.name}` : 'Add a batch'} onClose={() => setForm(null)} wide>
        {form ? <BatchForm initial={form} onCancel={() => setForm(null)} onSaved={(b) => { setForm(null); list.reload(); seats.reload(); choose(b.id); flash('success', `${b.name} saved.`); }} /> : null}
      </Modal>
    </>
  );
}
