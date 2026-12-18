// "Batches & seats" (main admin) / "My batch" (tutor), in the approved prototype's design:
// batch cards with seats, tutor and students, the inline add/edit form, and the selected batch's daily-task progress.
import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, addMinutes, fmtClock, waLink } from '../../lib/format.js';
import { progressFor } from '../../lib/progress.js';
import { useBatchChoice, useStaffBatches } from './shared.jsx';

const EMPTY = { name: '', start_time: '18:00', duration_min: 120, days: 'Mon · Wed · Fri', seats: 10, course: 'all', starts_on: '', active: true };
const PHASE = { all: 'Phase 1 and Phase 2', p1: 'Phase 1 only', p2: 'Phase 2 only' };
const lbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800' };
const inp = { fontSize: '16px', padding: '11px 12px', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit' };
const outBtn = { cursor: 'pointer', background: '#FFFFFF', color: '#0E2350', border: '1px solid #C3CAD8', fontWeight: '800', padding: '10px 16px', borderRadius: '10px' };
const redBtn = { cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '12px 18px', borderRadius: '12px' };
const icon = (t) => { const h = Number(String(t).split(':')[0]); return h < 12 ? '☀' : h < 17 ? '☼' : '☾'; };
const hours = (m) => `${Math.round((m / 60) * 10) / 10} hour${m === 60 ? '' : 's'}`;
export const bTime = (b) => `${fmtClock(b.start_time)} – ${fmtClock(addMinutes(b.start_time, b.duration_min))} ET`;

function BatchForm({ initial, onSaved, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...initial, start_time: (initial?.start_time || EMPTY.start_time).slice(0, 5), starts_on: initial?.starts_on || '' });
  const [st, setSt] = useState({ busy: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.name.trim()) return setSt({ busy: false, err: 'Give the batch a name.' });
    const seats = Number(f.seats); const dur = Number(f.duration_min);
    if (!(seats >= 1 && seats <= 100)) return setSt({ busy: false, err: 'Seats must be between 1 and 100.' });
    if (!(dur >= 15 && dur <= 480)) return setSt({ busy: false, err: 'Class length must be between 15 and 480 minutes.' });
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
    <div id="bform" style={{ background: '#FFFFFF', border: '2px solid #0E2350', borderRadius: '20px', padding: 'clamp(14px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '14px', scrollMarginTop: '20px' }}>
      <h2 style={{ fontSize: '22px' }}>{initial?.id ? `Edit ${initial.name}` : 'Add a batch'}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '12px' }}>
        <label style={lbl}>Batch name<input type="text" value={f.name} onChange={set('name')} placeholder="e.g. Weekend batch" maxLength={60} style={inp} /></label>
        <label style={lbl}>Start time (Eastern)<input type="time" value={f.start_time} onChange={set('start_time')} step="900" style={inp} /><span style={{ fontSize: '13px', fontWeight: '600', color: '#5C677E' }}>Ends at {fmtClock(addMinutes(f.start_time || '00:00', Number(f.duration_min) || 0))}</span></label>
        <label style={lbl}>Class length (minutes)<input type="number" min="15" max="480" value={f.duration_min} onChange={set('duration_min')} style={inp} /></label>
        <label style={lbl}>Class days<input type="text" value={f.days} onChange={set('days')} placeholder="Mon · Wed · Fri" style={inp} /></label>
        <label style={lbl}>Seats<input type="number" min="1" max="100" value={f.seats} onChange={set('seats')} style={inp} /></label>
        <label style={lbl}>Course<select value={f.course} onChange={set('course')} style={inp}><option value="all">Phase 1 and Phase 2</option><option value="p1">Phase 1 only</option><option value="p2">Phase 2 only</option></select></label>
        <label style={lbl}>Course starts on (optional)<input type="date" value={f.starts_on} onChange={set('starts_on')} style={inp} /></label>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button type="button" role="switch" aria-checked={f.active ? 'true' : 'false'} aria-label="Open for new students" className="pk-sw" onClick={() => setF({ ...f, active: !f.active })}><span className="pk-sw-k" /></button>
        <span style={{ fontWeight: '700' }}>{f.active ? 'Open for new students' : 'Closed (hidden at checkout)'}</span>
      </div>
      {st.err ? <p role="alert" style={{ color: '#B3261E', fontWeight: '700' }}>{st.err}</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={save} disabled={st.busy} style={{ ...redBtn, padding: '12px 20px', opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Saving…' : 'Save batch'}</button>
        <button type="button" onClick={onCancel} style={{ ...outBtn, padding: '12px 18px', borderRadius: '12px' }}>Cancel</button>
      </div>
    </div>
  );
}

export default function StaffBatches() {
  const { isAdmin, can } = useAuth();
  const list = useStaffBatches();
  const [batch, choose] = useBatchChoice(list.data);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const ids = (list.data || []).map((b) => b.id).join(',');
  const d = useLoad(async () => {
    const bs = list.data || [];
    if (!bs.length) return { seats: {}, tutors: {}, rosters: {}, tasks: [], comp: [] };
    const [seats, links, tasks] = await Promise.all([
      supabase.rpc('public_batches').then(must),
      supabase.from('batch_tutors').select('batch_id,tutor_id').in('batch_id', bs.map((b) => b.id)).then(({ data }) => data || []),
      supabase.from('daily_tasks').select('id,task_date,batch_id').in('batch_id', bs.map((b) => b.id)).then(must),
    ]);
    const rosterList = await Promise.all(bs.map((b) => (isAdmin || can('roster', b.id) ? supabase.rpc('batch_roster', { p_batch: b.id }).then(({ data }) => [b.id, data || []]) : Promise.resolve([b.id, null]))));
    const tids = (tasks || []).map((t) => t.id);
    const comp = tids.length ? must(await supabase.from('task_completions').select('task_id,student_id').in('task_id', tids)) || [] : [];
    const tids2 = [...new Set((links || []).map((l) => l.tutor_id))];
    const people = isAdmin && tids2.length ? (await supabase.from('profiles').select('id,full_name,email').in('id', tids2)).data || [] : [];
    const nameOf = Object.fromEntries(people.map((x) => [x.id, x.full_name || x.email]));
    const tutors = {};
    (links || []).forEach((l) => { (tutors[l.batch_id] = tutors[l.batch_id] || []).push(nameOf[l.tutor_id] || (isAdmin ? 'Tutor' : 'You')); });
    return { seats: Object.fromEntries((seats || []).map((b) => [b.id, b])), tutors, rosters: Object.fromEntries(rosterList), tasks: tasks || [], comp };
  }, [ids, isAdmin]);
  const prog = useMemo(() => {
    if (!batch || !d.data || !d.data.rosters[batch.id]) return [];
    const ts = d.data.tasks.filter((t) => t.batch_id === batch.id);
    return d.data.rosters[batch.id].map((s) => ({ s, p: progressFor(ts, new Set(d.data.comp.filter((c) => c.student_id === s.student_id).map((c) => c.task_id))) }));
  }, [batch, d.data]);

  if (list.loading && !list.data) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  if (list.error) return <p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>{list.error}</p>;
  const batches = list.data;
  const flash = (text, ok = true) => setMsg({ text, ok });
  const remove = async (b) => {
    if (!window.confirm(`Remove ${b.name}? This can't be undone.`)) return;
    const { error } = await supabase.from('batches').delete().eq('id', b.id);
    if (error) flash(error.message, false); else { flash(`${b.name} removed.`); list.reload(); }
  };
  const avg = prog.length ? Math.round(prog.reduce((a, r) => a + r.p.pct, 0) / prog.length) : 0;
  const low = prog.filter((r) => r.p.due && r.p.pct < 40).length;
  const doneToday = prog.filter((r) => r.p.today.split('/')[0] === r.p.today.split('/')[1] && r.p.today !== '0/0').length;
  const FLAG = { green: ['#E6F4EA', '#1E7A3C'], blue: ['#EAF1FC', '#2B4C8C'], red: ['#FBEAEB', '#A81E2C'], grey: ['#F1F4F9', '#415276'] };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <p style={{ color: '#415276', flex: '1 1 320px' }}>{isAdmin ? <>Every class is <b>2 hours</b> on Zoom. Students pick a batch at checkout and see how many seats are left. When a batch is full it can't be chosen.</> : 'Your batch, its students and their daily-task progress.'}</p>
        {isAdmin ? <button type="button" onClick={() => { setForm({}); setTimeout(() => document.getElementById('bform')?.scrollIntoView({ block: 'start' }), 30); }} style={redBtn}>+ Add a batch</button> : null}
      </div>
      {msg.text ? <p role={msg.ok ? 'status' : 'alert'} style={{ color: msg.ok ? '#1E7A3C' : '#B3261E', fontWeight: '700' }}>{msg.text}</p> : null}
      {form ? <BatchForm initial={form} onCancel={() => setForm(null)} onSaved={(b) => { setForm(null); list.reload(); choose(b.id); flash(`${b.name} saved.`); }} /> : null}
      {!batches.length ? <p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>{isAdmin ? 'No batches yet. Add your first batch.' : 'You are not assigned to a batch yet. Ask a main admin to add you to one in Team & access.'}</p> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: '16px' }}>
        {batches.map((b) => {
          const s = d.data?.seats[b.id]; const taken = s ? s.taken : 0; const left = Math.max(0, b.seats - taken); const pct = Math.round((taken / b.seats) * 100);
          const roster = d.data?.rosters[b.id];
          const tutors = d.data?.tutors[b.id] || [];
          return (
            <div key={b.id} className="pk-bcard" data-batch={b.name} style={{ background: '#FFFFFF', border: `${batch?.id === b.id ? '2px solid #0E2350' : '1px solid #D4D9E4'}`, borderRadius: '20px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <span aria-hidden="true" style={{ flex: '0 0 auto', width: '46px', height: '46px', borderRadius: '12px', background: '#EAF1FC', color: '#2B4C8C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>{icon(b.start_time)}</span>
                <div style={{ flex: '1 1 auto', minWidth: '0' }}><p style={{ fontWeight: '800', fontSize: '18px', overflowWrap: 'anywhere' }}>{b.name}</p><p style={{ color: '#415276', fontSize: '14px', fontWeight: '700' }}>{bTime(b)} · {hours(b.duration_min)}</p><p style={{ color: '#5C677E', fontSize: '13px' }}>{b.days} · {PHASE[b.course]}{b.starts_on ? ` · starts ${b.starts_on}` : ''}</p></div>
                <span style={{ flex: '0 0 auto', fontSize: '12px', fontWeight: '800', padding: '4px 10px', borderRadius: '999px', background: !b.active ? '#F1F4F9' : left ? '#E6F4EA' : '#FBEAEB', color: !b.active ? '#415276' : left ? '#1E7A3C' : '#A81E2C' }}>{!b.active ? 'Closed' : left ? `${left} left` : 'Full'}</span>
              </div>
              <div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '800', color: '#415276' }}><span>{taken} of {b.seats} seats taken</span><span>{pct}%</span></div><div style={{ height: '8px', background: '#E2E6EE', borderRadius: '4px', overflow: 'hidden', marginTop: '6px' }}><div style={{ height: '8px', width: `${pct}%`, background: left <= 1 ? '#C92636' : '#2B4C8C' }} /></div></div>
              <p style={{ fontSize: '14px', color: '#415276' }}><b style={{ color: '#0E2350' }}>Tutor:</b> {tutors.length ? tutors.join(', ') : 'No tutor yet'}</p>
              {roster ? (
                <details style={{ borderTop: '1px solid #E2E6EE', paddingTop: '6px' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: '800', color: '#2B4C8C', minHeight: '44px', display: 'flex', alignItems: 'center' }}>Students ({roster.length})</summary>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {!roster.length ? <p style={{ fontSize: '13px', color: '#5C677E' }}>No students yet.</p> : null}
                    {roster.map((x) => <p key={x.student_id} style={{ fontSize: '14px', overflowWrap: 'anywhere' }}><b>{x.full_name || x.email}</b> · {PLAN_INFO[x.plan]?.short}<span style={{ display: 'block', color: '#5C677E', fontSize: '13px' }}>{x.email}{x.whatsapp || x.phone ? ` · ${x.whatsapp || x.phone}` : ''}</span></p>)}
                  </div>
                </details>
              ) : null}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                {batch?.id !== b.id ? <button type="button" onClick={() => choose(b.id)} style={outBtn}>Show progress</button> : <span style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C' }}>Showing progress below</span>}
                {isAdmin ? <button type="button" onClick={() => { setForm(b); setTimeout(() => document.getElementById('bform')?.scrollIntoView({ block: 'start' }), 30); }} style={outBtn}>Edit</button> : null}
                {isAdmin && !taken ? <button type="button" onClick={() => remove(b)} style={{ ...outBtn, color: '#A81E2C' }}>Remove batch</button> : null}
                {isAdmin && taken ? <span style={{ fontSize: '13px', color: '#5C677E' }}>Move or refund students before removing this batch.</span> : null}
              </div>
            </div>
          );
        })}
      </div>
      {batch ? (
        <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><h2 style={{ fontSize: '22px' }}>Students &amp; daily-task progress · {batch.name}</h2><span style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>Change batch with the BATCH menu above</span></div>
          {!(isAdmin || can('roster', batch.id)) ? <p style={{ color: '#5C677E' }}>Ask a main admin if you need to see this batch's student list.</p>
            : d.loading && !d.data ? <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>
            : !prog.length ? <p style={{ color: '#5C677E' }}>No students in this batch yet.</p>
            : <p style={{ color: '#415276', fontWeight: '700' }}>{prog.length} student{prog.length === 1 ? '' : 's'} · class average {avg}% · {doneToday} finished today’s tasks{low ? ` · ${low} need a nudge` : ''}</p>}
          <div className="pk-proglist" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '12px' }}>
            {prog.map(({ s, p }) => (
              <div key={s.student_id} className="pk-prog" style={{ border: '1px solid #E2E6EE', borderRadius: '16px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '0' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <div style={{ flex: '1 1 auto', minWidth: '0' }}><p style={{ fontWeight: '800', fontSize: '17px', overflowWrap: 'anywhere' }}>{s.full_name || s.email}</p><p style={{ color: '#5C677E', fontSize: '13px', overflowWrap: 'anywhere' }}>{PLAN_INFO[s.plan]?.short} · {s.email}</p></div>
                  <span style={{ flex: '0 0 auto', fontSize: '12px', fontWeight: '800', padding: '4px 10px', borderRadius: '999px', background: FLAG[p.flag[1]][0], color: FLAG[p.flag[1]][1] }}>{p.flag[0]}</span>
                </div>
                <div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '800', color: '#415276' }}><span>Overall tasks done</span><span>{p.pct}%</span></div><div style={{ height: '8px', background: '#E2E6EE', borderRadius: '4px', overflow: 'hidden', marginTop: '6px' }}><div style={{ height: '8px', width: `${p.pct}%`, background: p.pct >= 75 ? '#1E8E3E' : p.pct >= 40 ? '#2B4C8C' : '#C92636' }} /></div></div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px', textAlign: 'center' }}>
                  {[['TODAY', p.today, p.today !== '0/0' && p.today.split('/')[0] === p.today.split('/')[1] ? '#1E7A3C' : '#0E2350'], ['THIS WEEK', p.week], ['STREAK', `${p.streak} d`]].map(([k, v, c]) => <div key={k} style={{ background: '#F7F9FC', borderRadius: '10px', padding: '8px 4px' }}><p style={{ fontSize: '11px', fontWeight: '800', color: '#5C677E', letterSpacing: '0.04em' }}>{k}</p><p style={{ fontWeight: '800', color: c }}>{v}</p></div>)}
                </div>
                <div><p style={{ fontSize: '12px', fontWeight: '800', color: '#5C677E', marginBottom: '4px' }}>LAST 14 DAYS</p><div style={{ display: 'flex', gap: '3px' }}>{p.strip.map((x) => <i key={x.d} title={x.title} style={{ flex: '1 1 0', maxWidth: '16px', height: '18px', borderRadius: '3px', background: x.color }} />)}</div></div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {s.whatsapp || s.phone ? <a href={waLink(s.whatsapp || s.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${s.full_name}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', background: '#FFFFFF', color: '#0E2350', border: '1px solid #C3CAD8', fontWeight: '800', padding: '0 14px', borderRadius: '10px' }}>WhatsApp</a> : null}
                  <a href={`mailto:${s.email}`} aria-label={`Email ${s.full_name}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', background: '#FFFFFF', color: '#0E2350', border: '1px solid #C3CAD8', fontWeight: '800', padding: '0 14px', borderRadius: '10px' }}>Email</a>
                </div>
              </div>
            ))}
          </div>
          {prog.length ? <p style={{ color: '#5C677E', fontSize: '13px' }}>Green squares: all tasks done that day · light green: some done · grey: none.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
