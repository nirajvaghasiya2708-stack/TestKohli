// Student portal in the approved prototype's design (Portal.dc.html → STUDENT PORTAL), on real data:
// welcome + progress, next live class on Zoom, today's tasks card → full calendar, course modules with PDFs.
import React, { useEffect, useMemo, useState } from 'react';
import { navigate } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, addMinutes, fmtClock, longDate, todayIso, ytId } from '../../lib/format.js';
import { loadStudentBase } from './studentData.js';
import ProtoCalendar, { addDaysIso, dayDiff, longLabel } from '../proto/Calendar.jsx';
import PdfSection from '../proto/PdfSection.jsx';
import PkModal from '../proto/PkModal.jsx';
import { HomeworkForm, HwChip } from '../proto/Homework.jsx';

const KIND_UI = {
  pdf: ['REVISION PDF', '#EAF1FC', '#2B4C8C'], video: ['YOUTUBE VIDEO', '#FBEAEB', '#C92636'], article: ['FRENCH ARTICLE', '#FFF4E0', '#8A5300'],
  exercise: ['EXERCISE', '#E6F4EA', '#1E7A3C'], other: ['TASK', '#F1F4F9', '#415276'],
};
const COURSE_DAYS = { p1: 122, p2: 46 };
const COURSE_MONTHS = { p1: 4, p2: 2 };
const btn = (bg) => ({ cursor: 'pointer', border: '0', background: bg, color: '#FFFFFF', fontWeight: '800', padding: '9px 14px', borderRadius: '10px', minHeight: '44px' });
const outline = { cursor: 'pointer', background: 'transparent', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '10px 16px', borderRadius: '12px', minHeight: '44px' };
const fieldLbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' };
const fieldInp = { fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC' };
const batchTime = (b) => `${fmtClock(b.start_time)} – ${fmtClock(addMinutes(b.start_time, b.duration_min))}`;

function BatchChange({ current, profile, onDone }) {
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
  if (opts.loading) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  const choices = (opts.data || []).filter((b) => b.id !== current?.id);
  return (
    <>
      <label style={fieldLbl}>Move to
        <select value={to} onChange={(e) => setTo(e.target.value)} style={fieldInp}>
          <option value="">Choose a batch…</option>
          {choices.map((b) => <option key={b.id} value={b.id} disabled={b.seats_left <= 0}>{b.name} · {batchTime(b)} ET · {b.seats_left > 0 ? `${b.seats_left} seats left` : 'full'}</option>)}
        </select>
      </label>
      <label style={fieldLbl}>Why do you want to change? (optional)<textarea value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} rows={3} style={{ ...fieldInp, resize: 'vertical' }} /></label>
      {st.err ? <p role="alert" style={{ color: '#C92636', fontWeight: '700' }}>{st.err}</p> : null}
      {st.ok ? <p role="status" style={{ color: '#1E7A3C', fontWeight: '700' }}>Request sent. Our team will confirm the change on WhatsApp.</p> : null}
      <button type="button" onClick={send} disabled={st.busy || st.ok} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '17px', padding: '15px', borderRadius: '12px', opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Sending…' : 'Send request'}</button>
    </>
  );
}

export default function StudentHome({ tab }) {
  const { user, profile } = useAuth();
  const today = todayIso();
  const d = useLoad(async () => {
    const base = await loadStudentBase(user.id);
    const [tasks, comp, mods, lessons, unlocks, hw] = await Promise.all([
      base.batchIds.length ? supabase.from('daily_tasks').select('*').in('batch_id', base.batchIds).order('task_date').order('sort').order('created_at').then(must) : [],
      supabase.from('task_completions').select('task_id').eq('student_id', user.id).then(must),
      supabase.from('modules').select('*').order('sort').then(must),
      supabase.from('lessons').select('*').order('sort').then(must),
      base.batchIds.length ? supabase.from('lesson_unlocks').select('lesson_id,batch_id').in('batch_id', base.batchIds).then(must) : [],
      supabase.from('homework_submissions').select('*').eq('student_id', user.id).then(must),
    ]);
    const phases = new Set(base.paid.map((e) => (e.plan === 'p2' ? 2 : 1)));
    return { ...base, tasks: tasks || [], done: new Set((comp || []).map((c) => c.task_id)), mods: (mods || []).filter((m) => phases.has(m.phase)), lessons: lessons || [], open: new Set((unlocks || []).map((u) => u.lesson_id)), openBatch: Object.fromEntries((unlocks || []).map((u) => [u.lesson_id, u.batch_id])), hw: Object.fromEntries((hw || []).map((h) => [h.lesson_id + ':' + h.batch_id, h])) };
  }, [user.id]);
  const [doneNow, setDoneNow] = useState(null);
  const [calOpen, setCalOpen] = useState(tab === 'tasks');
  const [calMonth, setCalMonth] = useState(today.slice(0, 7));
  const [calSel, setCalSel] = useState(today);
  const [video, setVideo] = useState('');
  const [pdf, setPdf] = useState(null);
  const [openMod, setOpenMod] = useState('');
  const [change, setChange] = useState(null);
  const [hwItem, setHwItem] = useState(null);
  const [hwNow, setHwNow] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => { setCalOpen(tab === 'tasks'); if (tab === 'library') setTimeout(() => document.getElementById('library')?.scrollIntoView({ block: 'start' }), 300); }, [tab]);
  useEffect(() => { setDoneNow(null); }, [d.data]);

  const data = d.data;
  const doneSet = doneNow || data?.done || new Set();
  const byDate = useMemo(() => {
    const m = {};
    (data?.tasks || []).forEach((t) => { (m[t.task_date] = m[t.task_date] || []).push(t); });
    return m;
  }, [data]);

  if (d.loading && !data) return <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '36px 24px 80px' }}><p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading your portal…</p></main>;
  if (d.error) return <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '36px 24px 80px' }}><p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>{d.error}</p></main>;

  const { paid, enrollments, batches, zoom, mods, lessons, open } = data;
  const first = (profile.full_name || '').trim().split(' ')[0] || 'Student';
  const pending = enrollments.filter((e) => e.status === 'pending' && !paid.some((p) => p.plan === e.plan));
  const main = paid[0];
  const B = main ? batches[main.batch_id] : null;
  const Z = (main && zoom[main.batch_id]) || {};
  const nDays = COURSE_DAYS[main?.plan] || 122;
  const start = B?.starts_on || null;
  const idxOf = (iso) => (start ? dayDiff(start, iso) : -1);
  const tasksOn = (iso) => byDate[iso] || [];
  const isDone = (t) => doneSet.has(t.id);
  const subOf = (it) => hwNow[it.key] || data.hw[it.key] || null;

  const toggle = async (t) => {
    const next = new Set(doneSet); const was = next.has(t.id);
    if (was) next.delete(t.id); else next.add(t.id);
    setDoneNow(next); setErr('');
    const { error } = was ? await supabase.from('task_completions').delete().eq('task_id', t.id).eq('student_id', user.id)
      : await supabase.from('task_completions').insert({ task_id: t.id, student_id: user.id });
    if (error) { setDoneNow(doneSet); setErr('Could not save your tick. Please try again.'); }
  };

  // ----- stats, like the prototype: today, this week, streak -----
  const todays = tasksOn(today); const tDone = todays.filter(isDone).length;
  const wd = (new Date(today + 'T12:00:00').getDay() + 6) % 7;
  let wDue = 0, wDone = 0;
  for (let i = 0; i <= wd; i++) { const ts = tasksOn(addDaysIso(today, -i)); wDue += ts.length; wDone += ts.filter(isDone).length; }
  const wPct = wDue ? Math.round((wDone / wDue) * 100) : 0;
  let streak = 0;
  for (let i = 0; i < 400; i++) { const ts = tasksOn(addDaysIso(today, -i)); const c = ts.filter(isDone).length; if (ts.length && c === ts.length) streak++; else if (i > 0 && ts.length) break; else if (i > 0 && !ts.length && start && idxOf(addDaysIso(today, -i)) < 0) break; }
  const streakTxt = streak + (streak === 1 ? ' day' : ' days');
  const ix = idxOf(today); const inR = !start || (ix >= 0 && ix < nDays);
  const kicker = !start ? `TODAY · ${longDate(today).toUpperCase()}` : ix < 0 ? `COURSE STARTS ${new Date(start + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }).toUpperCase()}` : ix >= nDays ? 'COURSE CALENDAR COMPLETE' : `TODAY · DAY ${ix + 1} OF ${nDays}`;
  const allToday = todays.length && tDone === todays.length;

  // ----- library: each lesson gives a lesson PDF and an exercise PDF -----
  const libMods = mods.map((m) => {
    const ls = lessons.filter((l) => l.module_id === m.id);
    const files = [];
    ls.forEach((l) => { files.push({ id: l.id + 'L', kind: 'lesson', title: l.title, path: l.lesson_path, open: open.has(l.id) && !!l.lesson_path, unlocked: open.has(l.id) }); });
    ls.forEach((l) => { files.push({ id: l.id + 'E', kind: 'exercise', title: `${l.title}: exercises`, path: l.exercise_path, open: open.has(l.id) && !!l.exercise_path, unlocked: open.has(l.id) }); });
    const real = files; // an opened lesson with no PDF yet still shows, as "PDF coming soon"
    const openCount = real.filter((f) => f.open).length;
    const isOpen = ls.some((l) => open.has(l.id));
    const id = m.phase === 2 ? 'P2' : (m.level || m.title.split(' ')[0]);
    const name = m.title.includes(' · ') ? m.title.split(' · ').slice(1).join(' · ') : m.title;
    return { m, id, name, files: real, lessonsN: real.filter((f) => f.kind === 'lesson').length, exercisesN: real.filter((f) => f.kind === 'exercise').length, total: real.length, openCount, pct: real.length ? Math.round((openCount / real.length) * 100) : 0, open: isOpen };
  });
  const libOpenTotal = libMods.reduce((a, x) => a + x.openCount, 0), libTotal = libMods.reduce((a, x) => a + x.total, 0);
  const cm = libMods.find((x) => x.m.id === openMod && x.open);
  const portalTag = main ? `${(PLAN_INFO[main.plan]?.short || '').toUpperCase()}${B ? ' · ' + B.name.toUpperCase() : ''}` : 'NOT ENROLLED YET';

  const selTasks = tasksOn(calSel); const selIdx = idxOf(calSel); const selDone = selTasks.filter(isDone).length;
  const taskRow = (t, where) => {
    const done = isDone(t); const ui = KIND_UI[t.kind] || KIND_UI.other; const vid = ytId(t.video_url || ''); const key = where + t.id;
    const isPdf = !!t.file_path; const isVideo = t.kind === 'video' && !!vid;
    return (
      <div key={t.id} className="pk-task" data-task={t.title} style={{ border: `1px solid ${done ? '#BFE3CB' : '#E2E6EE'}`, background: done ? '#F3FAF5' : '#FFFFFF', borderRadius: '14px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <button type="button" role="checkbox" aria-checked={done ? 'true' : 'false'} aria-label={`Mark done: ${t.title}`} onClick={() => toggle(t)} className="pk-taskbox" style={{ cursor: 'pointer', flex: '0 0 auto', borderRadius: '9px', border: `2px solid ${done ? '#1E7A3C' : '#8A93A8'}`, background: done ? '#1E7A3C' : '#FFFFFF', color: '#FFFFFF', fontWeight: '900', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '2px' }}>{done ? '✓' : ''}</button>
          <div style={{ flex: '1 1 auto', minWidth: '0' }}>
            <span className="pk-tinyup pk-chip" style={{ display: 'inline-block', fontSize: '11px', fontWeight: '800', letterSpacing: '0.06em', padding: '3px 8px', borderRadius: '999px', background: ui[1], color: ui[2] }}>{(String(t.label || '').trim() || ui[0]).toUpperCase()}</span>
            <p style={{ fontWeight: '800', marginTop: '4px', overflowWrap: 'anywhere', textDecoration: done ? 'line-through' : 'none', color: done ? '#415276' : '#0E2350' }}>{t.title}</p>
            {t.note ? <p style={{ fontSize: '14px', color: '#415276', overflowWrap: 'anywhere' }}>{t.note}</p> : null}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingLeft: '42px' }}>
          {isPdf ? <><button type="button" onClick={() => setPdf({ where, path: t.file_path, title: t.title, file: `${t.title}.pdf`, kicker: `${(String(t.label || '').trim() || ui[0]).toUpperCase()}${start && idxOf(t.task_date) >= 0 ? ' · DAY ' + (idxOf(t.task_date) + 1) : ''}` })} style={btn('#0E2350')}>Open PDF</button></> : null}
          {isVideo ? <><button type="button" onClick={() => setVideo(video === key ? '' : key)} style={btn('#C92636')}>{video === key ? 'Hide video' : 'Watch video'}</button><a href={`https://www.youtube.com/watch?v=${vid}`} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', color: '#2B4C8C', fontWeight: '800', padding: '0 6px' }}>Open on YouTube</a></> : null}
          {!isPdf && !isVideo && t.video_url ? <a href={t.video_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', color: '#2B4C8C', fontWeight: '800', padding: '0 6px' }}>Open link</a> : null}
          {!isPdf && !isVideo && !t.video_url && (t.kind === 'pdf' || t.kind === 'video') ? <span style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>{t.kind === 'video' ? 'Your teacher will add the video link soon.' : 'Your teacher will add the PDF soon.'}</span> : null}
        </div>
        {isVideo ? (video === key ? (
          <div style={{ position: 'relative', width: '100%', maxWidth: '640px', aspectRatio: '16 / 9', borderRadius: '12px', overflow: 'hidden', background: '#000' }}>
            <iframe src={`https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1&autoplay=1`} title={t.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
          </div>
        ) : (
          <button type="button" onClick={() => setVideo(key)} aria-label={`Play video: ${t.title}`} className="pk-vthumb" style={{ position: 'relative', display: 'block', width: '100%', maxWidth: '480px', aspectRatio: '16 / 9', borderRadius: '12px', overflow: 'hidden', background: '#0E2350', padding: '0', border: '0', cursor: 'pointer' }}>
            <img src={`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`} alt="" loading="lazy" style={{ position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover' }} />
            <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: '68px', height: '48px', margin: '-24px 0 0 -34px', borderRadius: '12px', background: '#C92636', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 18px rgba(0,0,0,.35)' }}><span style={{ width: '0', height: '0', borderTop: '11px solid transparent', borderBottom: '11px solid transparent', borderLeft: '18px solid #FFFFFF', marginLeft: '4px' }} /></span>
          </button>
        )) : null}
      </div>
    );
  };

  return (
    <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '36px 24px 80px', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {pending.map((e) => (
        <div key={e.id} role="status" style={{ background: '#FFF4E0', border: '1px solid #F2D29B', borderRadius: '20px', padding: '18px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
          <p style={{ flex: '1 1 260px', fontWeight: '800', color: '#8A4B00' }}>Your payment for {PLAN_INFO[e.plan].name} isn't finished.</p>
          <button type="button" onClick={() => navigate(`/enroll?plan=${e.plan}`)} style={{ ...btn('#C92636'), padding: '10px 16px', borderRadius: '12px' }}>Complete payment</button>
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <p style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.08em' }}>STUDENT PORTAL · {portalTag}</p>
          <h1 style={{ fontSize: 'clamp(28px, 4.5vw, 40px)', lineHeight: '1.08' }}>Bonjour, {first}!</h1>
          <p style={{ color: '#415276' }}>{paid.length ? `${libOpenTotal} of ${libTotal} PDFs open · your teacher opens the next one after class.` : 'Your classes, daily tasks and course PDFs appear here after you enrol.'} <a href="/portal/account" onClick={(e) => { e.preventDefault(); navigate('/portal/account'); }} className="pk-acctlink" style={{ color: '#2B4C8C', fontWeight: '800', whiteSpace: 'nowrap', display: 'inline-block', padding: '12px 0', minHeight: '44px' }}>My account</a></p>
        </div>
        {paid.length ? <div style={{ minWidth: '240px', flex: '0 1 320px' }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '700', color: '#5C677E' }}><span>Course progress</span><span>{libTotal ? Math.round((libOpenTotal / libTotal) * 100) : 0}%</span></div><div style={{ height: '10px', background: '#E2E6EE', borderRadius: '5px', overflow: 'hidden', marginTop: '6px' }}><div style={{ height: '10px', width: `${libTotal ? Math.round((libOpenTotal / libTotal) * 100) : 0}%`, background: '#2B4C8C', borderRadius: '5px', transition: 'width 0.4s' }} /></div></div> : null}
      </div>

      {!paid.length ? (
        <section style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ fontSize: '24px' }}>Start your course</h2>
          <p style={{ color: '#415276' }}>You're not enrolled in a course yet. Choose a phase to pick your class time and pay securely.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button type="button" onClick={() => navigate('/enroll?plan=p1')} style={{ ...btn('#C92636'), padding: '12px 18px', borderRadius: '12px' }}>Phase 1 – Grammar</button>
            <button type="button" onClick={() => navigate('/enroll?plan=p2')} style={outline}>Phase 2 – Practice</button>
            <button type="button" onClick={() => navigate('/enroll?plan=p3')} style={outline}>Phase 3 – 1:1 with Kohli</button>
          </div>
          <p style={{ fontSize: '14px', color: '#5C677E' }}>Not sure where to start? <a href="/consultation" onClick={(e) => { e.preventDefault(); navigate('/consultation'); }} style={{ color: '#C92636', fontWeight: '800' }}>Book a 1:1 consultation</a></p>
        </section>
      ) : null}

      {paid.map((e) => {
        const b = batches[e.batch_id]; const z = zoom[e.batch_id] || {};
        return (
          <section key={e.id} style={{ background: '#F1F4F9', border: '1px solid #D4D9E4', borderRadius: '24px', padding: '24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '20px' }}>
            <div style={{ flex: '1 1 320px', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p style={{ fontSize: '13px', fontWeight: '800', color: '#0B5CFF', letterSpacing: '0.08em' }}>NEXT LIVE CLASS · ZOOM</p>
              <h2 style={{ fontSize: '24px' }}>{b ? `${b.name} · ${batchTime(b)} ET` : 'Your batch'}</h2>
              <p style={{ color: '#415276' }}>{b ? `${b.days} · ${Math.round((b.duration_min / 60) * 10) / 10} hours on Zoom` : ''}{z.next_class_note ? ` · ${z.next_class_note}` : ''}{b?.starts_on && b.starts_on > today ? ` · starts ${longDate(b.starts_on)}` : ''}</p>
              {z.zoom_link ? <p style={{ color: '#415276', fontSize: '14px' }}>Meeting ID: <b>{z.meeting_id || '—'}</b> · Passcode: <b>{z.passcode || '—'}</b></p> : <p style={{ color: '#415276', fontSize: '14px' }}>Your tutor will add the Zoom link here soon.</p>}
              <button type="button" onClick={() => setChange(b || {})} style={{ alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: '0', padding: '10px 0', minHeight: '44px', color: '#2B4C8C', fontWeight: '800', textDecoration: 'underline' }}>Request a batch change</button>
            </div>
            {z.zoom_link ? (
              <a href={z.zoom_link} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', background: '#0B5CFF', color: '#FFFFFF', fontWeight: '800', padding: '15px 22px', borderRadius: '14px', display: 'flex', alignItems: 'center', gap: '10px' }}><svg aria-hidden="true" width="24" height="18" viewBox="0 0 24 18"><rect x="0" y="0" width="16" height="18" rx="3" fill="#FFFFFF" /><path d="M16 6l8-5v16l-8-5z" fill="#FFFFFF" /></svg>Join on Zoom</a>
            ) : null}
          </section>
        );
      })}

      {paid.length && !calOpen ? (
        <section id="dailycard" className="pk-lift" style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: 'clamp(16px, 3vw, 24px)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '18px 24px', scrollMarginTop: '20px' }}>
          <div style={{ flex: '1 1 340px', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px 12px' }}>
              <div style={{ minWidth: '0' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#C92636', letterSpacing: '0.08em' }}>{kicker}</p><h2 style={{ fontSize: 'clamp(22px, 3.6vw, 26px)' }}>Daily tasks</h2></div>
              <span style={{ fontSize: '13px', fontWeight: '800', padding: '5px 10px', borderRadius: '999px', background: allToday ? '#E6F4EA' : '#F1F4F9', color: allToday ? '#1E7A3C' : '#415276' }}>{todays.length ? `${tDone} of ${todays.length} done` : 'No tasks today'}</span>
            </div>
            <div style={{ height: '8px', background: '#E2E6EE', borderRadius: '4px', overflow: 'hidden' }}><div style={{ height: '8px', width: `${todays.length ? Math.round((tDone / todays.length) * 100) : 0}%`, background: '#1E8E3E', borderRadius: '4px' }} /></div>
            <div className="pk-calmini" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 14px' }}>
              {todays.map((t) => { const dn = isDone(t); return (
                <button key={t.id} type="button" role="checkbox" aria-checked={dn ? 'true' : 'false'} aria-label={`Mark done: ${t.title}`} onClick={() => toggle(t)} style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '0', fontSize: '14px', fontWeight: '700', color: dn ? '#5C677E' : '#0E2350', background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', textAlign: 'left', minHeight: '32px' }}>
                  <span style={{ flex: '0 0 auto', width: '18px', height: '18px', borderRadius: '6px', border: `2px solid ${dn ? '#1E7A3C' : '#A3ACBE'}`, background: dn ? '#1E7A3C' : '#FFFFFF', color: '#FFFFFF', fontSize: '11px', fontWeight: '900', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{dn ? '✓' : ''}</span>
                  <span style={{ minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: dn ? 'line-through' : 'none' }}>{t.title}</span>
                </button>
              ); })}
            </div>
            {!inR ? null : null}
            <p style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>This week {wPct}% · Streak {streakTxt}</p>
            {err ? <p role="alert" style={{ color: '#C92636', fontWeight: '700' }}>{err}</p> : null}
          </div>
          <button type="button" onClick={() => { setCalOpen(true); setCalSel(today); setCalMonth(today.slice(0, 7)); setPdf(null); setTimeout(() => document.getElementById('daily')?.scrollIntoView({ block: 'start' }), 30); }} className="pk-calcta" style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '16px', padding: '14px 22px', borderRadius: '14px', minHeight: '50px', flex: '0 0 auto' }}>Open calendar</button>
        </section>
      ) : null}

      {paid.length && calOpen ? (
        <section id="daily" style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: 'clamp(16px, 3vw, 24px)', display: 'flex', flexDirection: 'column', gap: '18px', scrollMarginTop: '20px' }}>
          <button type="button" onClick={() => { setCalOpen(false); setVideo(''); if (pdf?.where === 'cal') setPdf(null); if (tab === 'tasks') navigate('/portal'); setTimeout(() => document.getElementById('dailycard')?.scrollIntoView({ block: 'start' }), 30); }} style={{ ...outline, alignSelf: 'flex-start' }}>← Back to my course</button>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px' }}>
            <div style={{ minWidth: '0' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#C92636', letterSpacing: '0.08em' }}>YOUR {COURSE_MONTHS[main.plan] || 4}-MONTH JOURNEY</p><h2 style={{ fontSize: 'clamp(24px, 4vw, 30px)' }}>Daily tasks</h2><p style={{ color: '#415276' }}>Short tasks every day from your teacher. Tick each one when you finish it.</p></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(84px, 1fr))', gap: '8px', flex: '1 1 300px', maxWidth: '420px' }}>
              {[['TODAY', `${tDone} / ${todays.length}`], ['THIS WEEK', `${wPct}%`], ['STREAK', streakTxt]].map(([k, v]) => <div key={k} style={{ background: '#F1F4F9', borderRadius: '14px', padding: '10px 12px' }}><p className="pk-tinyup" style={{ fontSize: '11px', fontWeight: '800', color: '#5C677E', letterSpacing: '0.06em' }}>{k}</p><p style={{ fontWeight: '800', fontSize: '20px' }}>{v}</p></div>)}
            </div>
          </div>
          <div className="pk-calwrap" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '20px', alignItems: 'start' }}>
            <ProtoCalendar month={calMonth} setMonth={setCalMonth} sel={calSel} onPick={(iso) => { setCalSel(iso); setVideo(''); if (pdf?.where === 'cal') setPdf(null); if (window.innerWidth < 900) setTimeout(() => document.getElementById('daytasks')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30); }}
              tasksOn={tasksOn} doneOf={isDone} start={start} days={nDays} months={COURSE_MONTHS[main.plan] || 4} mode="student" />
            <div id="daytasks" style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '0', scrollMarginTop: '20px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><p style={{ fontWeight: '800', fontSize: '19px' }}>{longLabel(calSel)}</p><p style={{ fontSize: '13px', fontWeight: '800', color: selTasks.length && selDone === selTasks.length ? '#1E7A3C' : '#5C677E' }}>{selTasks.length ? `${selDone} of ${selTasks.length} done` : ''}</p></div>
              <p style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>{start ? (selIdx >= 0 && selIdx < nDays ? `Day ${selIdx + 1} of ${nDays}${calSel > today ? ' · coming up' : calSel === today ? ' · today' : ''}` : 'Outside the course dates') : (calSel === today ? 'Today' : calSel > today ? 'Coming up' : '')}</p>
              {!selTasks.length ? <p style={{ color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '14px' }}>No tasks on this day.</p> : null}
              {selTasks.map((t) => taskRow(t, 'cal'))}
              {err ? <p role="alert" style={{ color: '#C92636', fontWeight: '700' }}>{err}</p> : null}
            </div>
          </div>
          {pdf && pdf.where === 'cal' ? <PdfSection pdf={pdf} onClose={() => setPdf(null)} /> : null}
        </section>
      ) : null}

      {paid.length && !calOpen ? (
        <section id="library" style={{ display: 'flex', flexDirection: 'column', gap: '16px', scrollMarginTop: '20px' }}>
          {!cm ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px' }}><h2 style={{ fontSize: 'clamp(24px, 4vw, 28px)' }}>Your course modules</h2><p style={{ color: '#5C677E', fontSize: '14px' }}>Your teacher opens each module and PDF as you progress.</p></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: '14px' }}>
                {libMods.map((x) => (
                  <div key={x.m.id} className="pk-mod" style={{ background: x.open ? '#FFFFFF' : '#F1F4F9', border: `1px solid ${x.open ? '#C3CAD8' : '#E2E6EE'}`, borderRadius: '20px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '230px', position: 'relative', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <span style={{ fontFamily: 'Anton, Impact, sans-serif', fontSize: '46px', lineHeight: '1', color: x.open ? '#C92636' : '#6B7590' }}>{x.id}</span>
                      <span style={{ fontSize: '12px', fontWeight: '800', padding: '5px 10px', borderRadius: '999px', background: x.open ? '#E6F4EA' : '#E2E6EE', color: x.open ? '#1E7A3C' : '#5C677E', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>{x.open ? 'Open' : 'Locked'}</span>
                    </div>
                    <div><p style={{ fontWeight: '800', fontSize: '18px', color: x.open ? '#0E2350' : '#5C677E' }}>Module {x.id} · {x.name}</p><p style={{ color: '#5C677E', fontSize: '14px', marginTop: '2px' }}>{x.lessonsN} lesson PDFs · {x.exercisesN} exercise PDFs</p></div>
                    <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '700', color: '#5C677E' }}><span>{x.openCount} of {x.total} PDFs open</span><span>{x.pct}%</span></div>
                      <div style={{ height: '8px', background: '#E2E6EE', borderRadius: '4px', overflow: 'hidden' }}><div style={{ height: '8px', width: `${x.pct}%`, background: x.open ? '#2B4C8C' : '#C3CAD8', borderRadius: '4px' }} /></div>
                    </div>
                    {x.open ? <button type="button" onClick={() => { setOpenMod(x.m.id); setPdf(null); setTimeout(() => document.getElementById('library')?.scrollIntoView({ block: 'start' }), 30); }} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '15px', padding: '12px 14px', borderRadius: '12px', minHeight: '46px' }}>Open module</button>
                      : <p style={{ display: 'flex', gap: '8px', alignItems: 'center', color: '#5C677E', fontSize: '14px', fontWeight: '700', minHeight: '46px' }}><svg aria-hidden="true" width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="#5C677E" strokeWidth="2"><rect x="1.5" y="8" width="13" height="9" rx="2" /><path d="M4.5 8V5.5a3.5 3.5 0 0 1 7 0V8" /></svg>Locked · your teacher will open it</p>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
                <button type="button" onClick={() => { setOpenMod(''); setPdf(null); }} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>← All modules</button>
                <div style={{ flex: '1 1 240px', minWidth: '0' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#C92636', letterSpacing: '0.08em' }}>MODULE {cm.id} · {cm.name.toUpperCase()}</p><h2 style={{ fontSize: 'clamp(24px, 4vw, 30px)' }}>{cm.id} · {cm.name}</h2></div>
                <p style={{ color: '#415276', fontSize: '14px', fontWeight: '700' }}>{cm.openCount} of {cm.total} PDFs open</p>
              </div>
              {pdf && pdf.where === 'lib' ? <PdfSection pdf={pdf} onClose={() => setPdf(null)} /> : null}
              {['lesson', 'exercise'].map((kind) => {
                const files = cm.files.filter((f) => f.kind === kind);
                return (
                  <section key={kind} style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 20px)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><h3 style={{ fontSize: '20px' }}>{kind === 'lesson' ? 'Lesson PDFs' : 'Exercise PDFs'}</h3><span style={{ color: '#5C677E', fontSize: '13px', fontWeight: '700' }}>{files.filter((f) => f.open).length} of {files.length} open</span></div>
                    {!files.length ? <p style={{ color: '#5C677E' }}>No PDFs here yet.</p> : null}
                    {files.map((f, i) => (
                      <div key={f.id} className="pk-frow" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', padding: '12px', border: `1px solid ${f.open ? '#C3CAD8' : '#E2E6EE'}`, background: f.open ? '#FFFFFF' : '#F7F9FC', borderRadius: '14px' }}>
                        <span style={{ flex: '0 0 auto', width: '36px', height: '36px', borderRadius: '10px', background: f.open ? '#EAF1FC' : '#E2E6EE', color: f.open ? '#2B4C8C' : '#5C677E', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800' }}>{i + 1}</span>
                        <div style={{ flex: '1 1 200px', minWidth: '0' }}><p style={{ fontWeight: '800', color: f.open ? '#0E2350' : '#5C677E', overflowWrap: 'anywhere' }}>{f.title}</p><p style={{ fontSize: '13px', color: '#5C677E' }}>{kind === 'lesson' ? 'Lesson' : 'Exercise'} {i + 1}{f.open ? '' : f.unlocked ? ' · PDF coming soon' : ' · opens after your class'}</p></div>
                        {f.open ? (
                          <div className="pk-fbtns" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => setPdf({ where: 'lib', path: f.path, title: f.title, file: `${f.title}.pdf`, kicker: `MODULE ${cm.id} · ${kind === 'lesson' ? 'LESSON' : 'EXERCISE'} ${i + 1}` })} style={{ ...btn('#0E2350'), padding: '10px 14px', minHeight: '42px' }}>Open</button>
                          </div>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#5C677E', fontSize: '13px', fontWeight: '800', background: '#E2E6EE', padding: '6px 10px', borderRadius: '999px' }}><svg aria-hidden="true" width="12" height="14" viewBox="0 0 16 18" fill="none" stroke="#5C677E" strokeWidth="2.2"><rect x="1.5" y="8" width="13" height="9" rx="2" /><path d="M4.5 8V5.5a3.5 3.5 0 0 1 7 0V8" /></svg>Locked</span>
                        )}
                      </div>
                    ))}
                  </section>
                );
              })}
              {(() => {
                const items = cm.files.filter((f) => f.kind === 'exercise' && f.open).map((f) => { const lessonId = f.id.slice(0, -1); const batchId = data.openBatch[lessonId]; return { ...f, lessonId, batchId, key: lessonId + ':' + batchId }; });
                return (
                  <section id="submithw" style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 20px)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><h3 style={{ fontSize: '20px' }}>Submit your homework</h3><span style={{ color: '#5C677E', fontSize: '13px', fontWeight: '700' }}>{items.filter((it) => subOf(it)).length} of {items.length} handed in</span></div>
                    <p style={{ color: '#415276', fontSize: '14px' }}>Finished an exercise? Send your work to your teacher: a PDF, photos of your notebook, a voice recording or a typed answer. Your teacher's comment shows up here.</p>
                    {!items.length ? <p style={{ color: '#5C677E' }}>You can hand in homework here once your teacher opens an exercise PDF.</p> : null}
                    {items.map((it, i) => { const sb = subOf(it); return (
                      <div key={it.id} className="pk-hwrow" data-hw={it.title} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', padding: '12px', border: '1px solid #C3CAD8', borderRadius: '14px' }}>
                        <div style={{ flex: '1 1 200px', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}><p style={{ fontWeight: '800', overflowWrap: 'anywhere' }}>{it.title}</p><HwChip status={sb?.status || 'none'} /></div>
                        <button type="button" onClick={() => setHwItem(it)} style={{ cursor: 'pointer', border: sb ? '1px solid #C3CAD8' : '0', background: sb ? '#FFFFFF' : '#C92636', color: sb ? '#0E2350' : '#FFFFFF', fontWeight: '800', padding: '10px 14px', borderRadius: '10px', minHeight: '44px' }}>{!sb ? 'Hand in homework' : sb.status === 'redo' ? 'Redo homework' : sb.status === 'reviewed' ? "See teacher's review" : 'View or change'}</button>
                      </div>
                    ); })}
                  </section>
                );
              })()}
            </div>
          )}
        </section>
      ) : null}

      <PkModal open={!!hwItem} kicker="HOMEWORK" title={hwItem?.title || ''} onClose={() => setHwItem(null)} wide>
        {hwItem ? <HomeworkForm key={hwItem.key} item={hwItem} sub={subOf(hwItem)} userId={user.id} onSaved={(r) => { setHwNow((x) => ({ ...x, [hwItem.key]: r })); setHwItem(null); setErr(''); }} /> : null}
      </PkModal>
      <PkModal open={!!change} kicker="YOUR CLASS TIME" title="Request a batch change" onClose={() => setChange(null)}>
        {change ? <BatchChange current={change} profile={profile} onDone={() => setChange(null)} /> : null}
      </PkModal>
    </main>
  );
}
