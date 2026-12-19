// "Homework" tab for admins and tutors: the batch's hand-ins (from the BATCH menu), with files, typed answers,
// voice recordings, and a review box (comment, Reviewed / Redo, a file back).
import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { useBatchChoice, useStaffBatches } from './shared.jsx';
import { FileList, HwChip, hwPath } from '../proto/Homework.jsx';
import { uploadHomeworkFile } from '../../lib/supabase.js';

const card = { background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 20px)', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' };

function Review({ sub, onSaved }) {
  const [comment, setComment] = useState(sub.comment || '');
  const [kept, setKept] = useState(sub.review_files || []);
  const [added, setAdded] = useState([]);
  const [st, setSt] = useState({ busy: '', err: '' });
  const save = async (status) => {
    setSt({ busy: status, err: '' });
    const up = [];
    try {
      for (const a of added) up.push(await uploadHomeworkFile(hwPath(sub.batch_id, sub.student_id, sub.lesson_id, a.name, 'review-'), a.file));
      const { data, error } = await supabase.rpc('review_homework', { p_id: sub.id, p_status: status, p_comment: comment, p_files: [...kept, ...up] });
      if (error) throw new Error(error.message);
      const gone = (sub.review_files || []).filter((f) => !kept.some((k) => k.path === f.path)).map((f) => f.path);
      if (gone.length) await supabase.storage.from('materials').remove(gone);
      setAdded([]); setSt({ busy: '', err: '' });
      onSaved(Array.isArray(data) ? data[0] : data, status);
    } catch (e) {
      if (up.length) await supabase.storage.from('materials').remove(up.map((u) => u.path));
      setSt({ busy: '', err: e.message });
    }
  };
  return (
    <div style={{ borderTop: '1px solid #E2E6EE', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800', fontSize: '14px' }}>Your comment to the student
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} rows={3} placeholder="e.g. Très bien! Watch the agreement in sentence 3." style={{ fontSize: '16px', fontWeight: '500', padding: '12px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC', resize: 'vertical', fontFamily: 'inherit', color: '#0E2350' }} />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', minHeight: '44px', cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '8px 14px', borderRadius: '12px', overflow: 'hidden' }}>+ Attach a corrected file
          <input type="file" multiple accept="application/pdf,.pdf,image/*,audio/*" aria-label="Attach a corrected file" onChange={(e) => { const arr = Array.from(e.target.files || []); e.target.value = ''; setAdded((a) => [...a, ...arr.map((f) => ({ file: f, name: f.name, type: f.type || '', size: f.size, local: URL.createObjectURL(f) }))]); }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
        </label>
        <span style={{ fontSize: '12px', color: '#5C677E' }}>PDF, photo or voice note</span>
      </div>
      <FileList files={[...kept, ...added]} onRemove={(i) => { if (i < kept.length) setKept(kept.filter((_, j) => j !== i)); else setAdded(added.filter((_, j) => j !== i - kept.length)); }} />
      {st.err ? <p role="alert" style={{ color: '#C92636', fontWeight: '700' }}>{st.err}</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <button type="button" onClick={() => save('reviewed')} disabled={!!st.busy} style={{ cursor: 'pointer', border: '0', background: '#1E7A3C', color: '#FFFFFF', fontWeight: '800', padding: '12px 18px', borderRadius: '12px', minHeight: '46px', opacity: st.busy ? 0.7 : 1 }}>{st.busy === 'reviewed' ? 'Saving…' : 'Mark reviewed'}</button>
        <button type="button" onClick={() => save('redo')} disabled={!!st.busy} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#A81E2C', fontWeight: '800', padding: '12px 18px', borderRadius: '12px', minHeight: '46px', opacity: st.busy ? 0.7 : 1 }}>{st.busy === 'redo' ? 'Saving…' : 'Ask to redo'}</button>
      </div>
    </div>
  );
}

export default function StaffHomework() {
  const { can } = useAuth();
  const list = useStaffBatches();
  const [batch] = useBatchChoice(list.data);
  const [filter, setFilter] = useState('submitted');
  const [taskF, setTaskF] = useState('');
  const [open, setOpen] = useState('');
  const [msg, setMsg] = useState('');
  const d = useLoad(async () => {
    if (!batch) return null;
    const [subs, unlocks, lessons, mods, roster] = await Promise.all([
      supabase.from('homework_submissions').select('*').eq('batch_id', batch.id).order('submitted_at', { ascending: false }).then(must),
      supabase.from('lesson_unlocks').select('lesson_id').eq('batch_id', batch.id).then(must),
      supabase.from('lessons').select('id,title,module_id,sort,exercise_path').order('sort').then(must),
      supabase.from('modules').select('id,title,level,phase,sort').order('sort').then(must),
      supabase.rpc('batch_roster', { p_batch: batch.id }).then(({ data }) => data || []),
    ]);
    // the exercises this batch can hand in: every lesson opened for it, in course order
    const openIds = new Set((unlocks || []).map((u) => u.lesson_id));
    const modOf = Object.fromEntries((mods || []).map((m, i) => [m.id, { ...m, i, short: m.phase === 2 ? 'P2' : (m.level || m.title.split(' ')[0]) }]));
    const tasks = (lessons || []).filter((l) => (openIds.has(l.id) && l.exercise_path) || (subs || []).some((x) => x.lesson_id === l.id))
      .sort((a, b) => ((modOf[a.module_id]?.i ?? 0) - (modOf[b.module_id]?.i ?? 0)) || (a.sort - b.sort))
      .map((l) => ({ id: l.id, title: l.title, label: `${modOf[l.module_id]?.short || ''} · ${l.title}: exercises` }));
    return { subs: subs || [], tasks, roster };
  }, [batch?.id]);
  const names = useMemo(() => Object.fromEntries((d.data?.roster || []).map((r) => [r.student_id, r])), [d.data]);
  if (list.loading && !list.data) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  if (!batch) return <p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>You are not assigned to a batch yet. Ask a main admin to add you to one in Team &amp; access.</p>;
  const canReview = can('tasks', batch.id) || can('library', batch.id);
  const data = d.data;
  const taskOf = Object.fromEntries((data?.tasks || []).map((t) => [t.id, t]));
  const subs = (data?.subs || []).filter((x) => (filter === 'all' || x.status === filter) && (!taskF || x.lesson_id === taskF));
  const n = (k) => (data?.subs || []).filter((x) => x.status === k).length;
  const chipBtn = (k, label) => <button key={k} type="button" aria-pressed={filter === k ? 'true' : 'false'} onClick={() => setFilter(k)} style={{ cursor: 'pointer', background: filter === k ? '#0E2350' : '#FFFFFF', color: filter === k ? '#FFFFFF' : '#0E2350', border: `1px solid ${filter === k ? '#0E2350' : '#D4D9E4'}`, fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>{label}</button>;
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <p style={{ color: '#415276' }}>Homework handed in by <b>{batch.name}</b>. Students hand in homework for every exercise you open in the Course library, from the “Submit your homework” section under the exercises. They send PDFs, photos, voice recordings or a typed answer, and see your comment in their portal.</p>
      {msg ? <p role="status" style={{ color: '#1E7A3C', fontWeight: '700' }}>{msg}</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        {chipBtn('submitted', `To review (${n('submitted')})`)}{chipBtn('redo', `Redo asked (${n('redo')})`)}{chipBtn('reviewed', `Reviewed (${n('reviewed')})`)}{chipBtn('all', `All (${(data?.subs || []).length})`)}
        <select value={taskF} onChange={(e) => setTaskF(e.target.value)} aria-label="Filter by exercise" style={{ fontSize: '15px', fontWeight: '700', padding: '10px 12px', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit', maxWidth: '100%' }}>
          <option value="">All exercises</option>
          {(data?.tasks || []).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>
      {d.loading && !data ? <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p> : null}
      {data && taskF ? (() => {
        const got = new Set(data.subs.filter((x) => x.lesson_id === taskF).map((x) => x.student_id));
        const missing = data.roster.filter((r) => !got.has(r.student_id));
        return <p style={{ background: '#F1F4F9', borderRadius: '12px', padding: '12px 14px', color: '#415276', fontWeight: '700' }}>{got.size} of {data.roster.length} students handed this in.{missing.length ? ` Not yet: ${missing.map((r) => r.full_name || r.email).join(', ')}.` : ''}</p>;
      })() : null}
      {data && !data.tasks.length ? <p style={{ color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '14px' }}>No exercise PDFs are open for this batch yet. Open an exercise with its PDF in the Course library and students can hand in homework for it.</p> : null}
      {data && data.tasks.length && !subs.length ? <p style={{ color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '14px' }}>{filter === 'submitted' ? 'Nothing waiting for review. 🎉' : 'Nothing here.'}</p> : null}
      {subs.map((x) => {
        const s = names[x.student_id]; const t = taskOf[x.lesson_id]; const isOpen = open === x.id || subs.length === 1;
        return (
          <div key={x.id} className="pk-hw" data-student={s?.full_name || ''} style={card}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '10px', justifyContent: 'space-between' }}>
              <div style={{ minWidth: '0', flex: '1 1 260px' }}>
                <p style={{ fontWeight: '800', fontSize: '17px', overflowWrap: 'anywhere' }}>{s?.full_name || s?.email || 'Student'}</p>
                <p style={{ color: '#415276', fontSize: '14px', overflowWrap: 'anywhere' }}>{t ? t.label : 'Exercise removed'}</p>
                <p style={{ color: '#5C677E', fontSize: '13px' }}>Sent {new Date(x.submitted_at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })} · {x.files.length} file{x.files.length === 1 ? '' : 's'}{x.text_answer ? ' · typed answer' : ''}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><HwChip status={x.status} short /><button type="button" onClick={() => setOpen(isOpen ? '' : x.id)} aria-expanded={isOpen ? 'true' : 'false'} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '9px 14px', borderRadius: '10px', minHeight: '44px' }}>{isOpen ? 'Close' : x.status === 'submitted' ? 'Review' : 'Open'}</button></div>
            </div>
            {isOpen ? (
              <>
                {x.text_answer ? <div style={{ background: '#F1F4F9', borderRadius: '12px', padding: '12px 14px' }}><p style={{ fontSize: '12px', fontWeight: '800', color: '#5C677E' }}>TYPED ANSWER</p><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text_answer}</p></div> : null}
                <FileList files={x.files} />
                {canReview ? <Review key={x.id + x.updated_at} sub={x} onSaved={(r, st) => { setMsg(st === 'redo' ? `Asked ${s?.full_name || 'the student'} to redo it.` : `Marked as reviewed. ${s?.full_name || 'The student'} sees your comment now.`); setOpen(''); d.reload(); }} />
                  : <p style={{ color: '#5C677E', fontSize: '14px' }}>{x.comment ? `Comment: ${x.comment}` : 'Only tutors with the course-library or daily-tasks permission can review.'}</p>}
              </>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
