import React, { useState } from 'react';
import { supabase, uploadPdf } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import PdfSection from '../proto/PdfSection.jsx';
import { useBatchChoice, useStaffBatches } from './shared.jsx';

function FileCell({ lesson, field, label, canUpload, onChanged, flash, onPreview }) {
  const [busy, setBusy] = useState(false);
  const path = lesson[field];
  const pick = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const p = `library/${lesson.id}/${field === 'lesson_path' ? 'lesson' : 'exercises'}-${Date.now()}.pdf`;
      await uploadPdf(p, file);
      const { error } = await supabase.from('lessons').update({ [field]: p }).eq('id', lesson.id);
      if (error) throw new Error(error.message);
      if (path) await supabase.storage.from('materials').remove([path]);
      flash('success', `${label} uploaded for “${lesson.title}”.`); onChanged();
    } catch (e) { flash('error', e.message); }
    setBusy(false);
  };
  const remove = async () => {
    const { error } = await supabase.from('lessons').update({ [field]: null }).eq('id', lesson.id);
    if (error) return flash('error', error.message);
    await supabase.storage.from('materials').remove([path]);
    flash('success', `${label} removed.`); onChanged();
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
      <span style={{ fontSize: '13px', fontWeight: '800', color: '#415276', minWidth: '84px' }}>{label}</span>
      {path ? <button type="button" onClick={() => onPreview({ path, title: `${lesson.title}${field === 'exercise_path' ? ': exercises' : ''}`, kicker: label.toUpperCase() })} style={{ cursor: 'pointer', background: 'transparent', border: '0', color: '#2B4C8C', fontWeight: '800', fontSize: '14px', padding: '8px 6px', minHeight: '44px' }}>Preview</button>
        : <span style={{ fontSize: '12px', fontWeight: '800', color: '#5C677E', background: '#E2E6EE', padding: '4px 10px', borderRadius: '999px' }}>No PDF</span>}
      {canUpload ? (
        <>
          <label className="btn btn-outline btn-sm pk-upl" aria-busy={busy ? 'true' : undefined}>
            {busy ? <span className="spin dark" aria-hidden="true" /> : null}{path ? 'Replace' : 'Upload'}
            <input type="file" accept="application/pdf" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {path ? <button type="button" onClick={() => { if (window.confirm('Remove this PDF?')) remove(); }} style={{ cursor: 'pointer', background: 'transparent', border: '0', color: '#C92636', fontWeight: '800', fontSize: '14px', padding: '8px 6px', minHeight: '44px' }}>Remove</button> : null}
        </>
      ) : null}
    </div>
  );
}

export default function StaffLibrary() {
  const { can, isAdmin } = useAuth();
  const batches = useStaffBatches();
  const [batch] = useBatchChoice(batches.data);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const flash = (kind, text) => setMsg({ text, ok: kind !== 'error' });
  const [modId, setModId] = useState('');
  const [pdf, setPdf] = useState(null);
  const [up, setUp] = useState({ title: '', lesson: null, exercise: null, open: true, busy: false });
  const d = useLoad(async () => {
    const [mods, lessons] = await Promise.all([
      supabase.from('modules').select('*').order('sort').then(must),
      supabase.from('lessons').select('*').order('sort').then(must),
    ]);
    return { mods: mods || [], lessons: lessons || [] };
  }, []);
  const u = useLoad(async () => (batch ? new Set((must(await supabase.from('lesson_unlocks').select('lesson_id').eq('batch_id', batch.id)) || []).map((x) => x.lesson_id)) : new Set()), [batch?.id]);
  if ((d.loading && !d.data) || (batches.loading && !batches.data)) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  if (d.error || batches.error) return <p role="alert" style={{ color: '#B3261E', fontWeight: 700 }}>{d.error || batches.error}</p>;
  const canLock = batch && can('library', batch.id);
  const canUpload = can('upload');
  const open = u.data || new Set();
  const mods = d.data.mods;
  const am = mods.find((m) => m.id === modId) || mods[0];
  const idOf = (m) => (m.phase === 2 ? 'P2' : m.level || m.title.split(' ')[0]);
  const nameOf = (m) => (m.title.includes(' · ') ? m.title.split(' · ').slice(1).join(' · ') : m.title);
  const setOpen = async (ids, on) => {
    if (!ids.length) return;
    const { error } = on
      ? await supabase.from('lesson_unlocks').upsert(ids.map((id) => ({ batch_id: batch.id, lesson_id: id })), { onConflict: 'batch_id,lesson_id' })
      : await supabase.from('lesson_unlocks').delete().eq('batch_id', batch.id).in('lesson_id', ids);
    if (error) flash('error', error.message); else u.reload();
  };
  const delLesson = async (l) => {
    if (!window.confirm(`Delete “${l.title}” and its PDFs for every batch?`)) return;
    const { error } = await supabase.from('lessons').delete().eq('id', l.id);
    if (error) return flash('error', error.message);
    const paths = [l.lesson_path, l.exercise_path].filter(Boolean);
    if (paths.length) await supabase.storage.from('materials').remove(paths);
    flash('success', 'Lesson removed.'); d.reload();
  };
  const doUpload = async () => {
    const title = up.title.trim();
    if (!title) return flash('error', 'Give the new lesson a title.');
    setUp({ ...up, busy: true });
    try {
      const sort = d.data.lessons.filter((l) => l.module_id === am.id).length + 1;
      const { data: row, error } = await supabase.from('lessons').insert({ module_id: am.id, title, sort }).select().single();
      if (error) throw new Error(error.message);
      const patch = {};
      if (up.lesson) { const p2 = `library/${row.id}/lesson-${Date.now()}.pdf`; await uploadPdf(p2, up.lesson); patch.lesson_path = p2; }
      if (up.exercise) { const p3 = `library/${row.id}/exercises-${Date.now()}.pdf`; await uploadPdf(p3, up.exercise); patch.exercise_path = p3; }
      if (Object.keys(patch).length) { const r2 = await supabase.from('lessons').update(patch).eq('id', row.id); if (r2.error) throw new Error(r2.error.message); }
      if (up.open && batch && canLock) await setOpen([row.id], true);
      flash('success', `“${title}” added to module ${idOf(am)}${up.open && batch && canLock ? `, open for ${batch.name}` : ', locked for now'}.`);
      setUp({ title: '', lesson: null, exercise: null, open: true, busy: false }); d.reload();
    } catch (e) { flash('error', e.message); setUp((x) => ({ ...x, busy: false })); }
  };
  const ls = am ? d.data.lessons.filter((l) => l.module_id === am.id) : [];
  const nOpen = ls.filter((l) => open.has(l.id)).length;
  const modOpen = nOpen > 0;
  const inp = { fontSize: '16px', padding: '12px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit' };
  const lbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {pdf ? <PdfSection pdf={pdf} onClose={() => setPdf(null)} /> : null}
      <p style={{ color: '#415276' }}>Open or lock whole modules and each lesson <b>for {batch ? batch.name : 'a batch'}</b>. Every batch has its own locks, so each tutor moves at their batch's pace. Uploaded PDFs are shared by all batches. Students see changes straight away.</p>
      {msg.text ? <p role={msg.ok ? 'status' : 'alert'} style={{ color: msg.ok ? '#1E7A3C' : '#C92636', fontWeight: '700' }}>{msg.text}</p> : null}
      {batch && !canLock ? <p style={{ background: '#EAF1FC', color: '#2B4C8C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>You can view the library. Ask a main admin if you need to lock or unlock lessons.</p> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))', gap: '10px' }} role="tablist" aria-label="Modules">
        {mods.map((m) => {
          const on = am && m.id === am.id; const mls = d.data.lessons.filter((l) => l.module_id === m.id); const n = mls.filter((l) => open.has(l.id)).length;
          return (
            <button key={m.id} type="button" role="tab" aria-selected={on ? 'true' : 'false'} onClick={() => setModId(m.id)} style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit', background: on ? '#0E2350' : '#FFFFFF', color: on ? '#FFFFFF' : '#0E2350', border: `2px solid ${on ? '#0E2350' : '#D4D9E4'}`, borderRadius: '16px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontFamily: 'Anton, Impact, sans-serif', fontSize: '30px', lineHeight: '1' }}>{idOf(m)}</span>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: '0' }}><span style={{ fontWeight: '800' }}>{nameOf(m)}</span><span style={{ fontSize: '13px', fontWeight: '700', color: on ? '#A9C8F5' : n ? '#1E7A3C' : '#5C677E' }}>{batch ? (n ? `${n} of ${mls.length} open` : 'Locked') : `${mls.length} lessons`} · {mls.reduce((a, l) => a + (l.lesson_path ? 1 : 0) + (l.exercise_path ? 1 : 0), 0)} PDFs</span></span>
            </button>
          );
        })}
      </div>
      {am ? (
        <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', justifyContent: 'space-between' }}>
            <div style={{ minWidth: '0' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#C92636', letterSpacing: '0.08em' }}>MODULE {idOf(am)}</p><h2 style={{ fontSize: '24px' }}>{idOf(am)} · {nameOf(am)}</h2></div>
            {batch ? <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontWeight: '800', color: modOpen ? '#1E7A3C' : '#5C677E' }}>{modOpen ? `Open for ${batch.name} · ${nOpen} of ${ls.length} lessons` : `Locked for ${batch.name}`}</span>
              {canLock ? <button type="button" role="switch" aria-checked={nOpen === ls.length && ls.length ? 'true' : 'false'} aria-label={`Module ${idOf(am)} open for students`} onClick={() => setOpen(ls.map((l) => l.id), !(nOpen === ls.length))} className="pk-sw"><span className="pk-sw-k" aria-hidden="true" /></button> : null}
            </div> : null}
          </div>
          {canUpload ? (
            <div style={{ background: '#F1F4F9', border: '1px dashed #8A93A8', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ fontWeight: '800', fontSize: '17px' }}>Add a new title with its PDF to module {idOf(am)}</p><p style={{ fontSize: '14px', color: '#415276', marginTop: '-6px' }}>It's added to the list below for every batch. Pick another module above to add it there instead.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '12px' }}>
                <label style={lbl}>Title<input type="text" value={up.title} onChange={(e) => setUp({ ...up, title: e.target.value })} placeholder="e.g. Possessive adjectives" style={inp} /></label>
                <label style={lbl}>Lesson PDF<input type="file" accept="application/pdf,.pdf" onChange={(e) => setUp({ ...up, lesson: e.target.files?.[0] || null })} style={{ ...inp, fontSize: '15px', padding: '9px', maxWidth: '100%' }} /></label>
                <label style={lbl}>Exercise PDF (optional)<input type="file" accept="application/pdf,.pdf" onChange={(e) => setUp({ ...up, exercise: e.target.files?.[0] || null })} style={{ ...inp, fontSize: '15px', padding: '9px', maxWidth: '100%' }} /></label>
              </div>
              {batch && canLock ? <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: '700', color: '#415276', minHeight: '32px' }}><input type="checkbox" checked={up.open} onChange={(e) => setUp({ ...up, open: e.target.checked })} style={{ width: '20px', height: '20px', accentColor: '#1E8E3E' }} />Open it for {batch.name} right away</label> : null}
              <button type="button" onClick={doUpload} disabled={up.busy} style={{ cursor: 'pointer', alignSelf: 'flex-start', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '16px', padding: '13px 20px', borderRadius: '12px', minHeight: '46px', opacity: up.busy ? 0.7 : 1 }}>{up.busy ? 'Uploading…' : 'Add title and upload PDF'}</button>
            </div>
          ) : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '19px' }}>Lessons and exercises {batch ? <span style={{ color: '#5C677E', fontSize: '14px' }}>· {nOpen} of {ls.length} open</span> : null}</h3>
              {canLock ? <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}><button type="button" onClick={() => setOpen(ls.map((l) => l.id), true)} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#1E7A3C', fontWeight: '800', padding: '8px 12px', borderRadius: '10px', minHeight: '44px' }}>Open all</button><button type="button" onClick={() => setOpen(ls.map((l) => l.id), false)} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#A81E2C', fontWeight: '800', padding: '8px 12px', borderRadius: '10px', minHeight: '44px' }}>Lock all</button></div> : null}
            </div>
            {!ls.length ? <p style={{ color: '#5C677E' }}>No lessons in this module yet.</p> : null}
            {ls.map((l, j) => {
              const on = open.has(l.id);
              return (
                <div key={l.id} className="pk-lrow" data-lesson={l.title} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 12px', border: '1px solid #E2E6EE', borderRadius: '12px', background: on ? '#FFFFFF' : '#F7F9FC' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontWeight: '800', color: '#5C677E', width: '26px' }}>{j + 1}</span>
                    <div style={{ flex: '1 1 200px', minWidth: '0' }}><p style={{ fontWeight: '800', overflowWrap: 'anywhere' }}>{l.title}</p><p style={{ fontSize: '13px', color: '#5C677E' }}>Lesson {j + 1}{l.lesson_path ? ' · lesson PDF' : ''}{l.exercise_path ? ' · exercise PDF' : ''}</p>{on && !l.lesson_path ? <p style={{ fontSize: '13px', fontWeight: '800', color: '#8A4B00' }}>Open, but no PDF uploaded yet: students see “PDF coming soon” until you upload one.</p> : null}</div>
                    {batch ? <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{ fontSize: '13px', fontWeight: '800', color: on ? '#1E7A3C' : '#5C677E' }}>{on ? 'Open' : 'Locked'}</span><button type="button" role="switch" aria-checked={on ? 'true' : 'false'} disabled={!canLock} aria-label={`Open “${l.title}” for ${batch.name}`} onClick={() => canLock && setOpen([l.id], !on)} className="pk-sw"><span className="pk-sw-k" aria-hidden="true" /></button></span> : null}
                    {isAdmin ? <button type="button" onClick={() => delLesson(l)} style={{ cursor: 'pointer', background: 'transparent', border: '0', color: '#C92636', fontWeight: '800', fontSize: '14px', padding: '8px 6px', minHeight: '44px' }}>Delete</button> : null}
                  </div>
                  <FileCell lesson={l} field="lesson_path" label="Lesson PDF" canUpload={canUpload} onChanged={d.reload} flash={flash} onPreview={setPdf} />
                  <FileCell lesson={l} field="exercise_path" label="Exercises" canUpload={canUpload} onChanged={d.reload} flash={flash} onPreview={setPdf} />
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
