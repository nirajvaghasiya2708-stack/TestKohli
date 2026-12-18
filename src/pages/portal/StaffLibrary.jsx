import React, { useState } from 'react';
import { supabase, uploadPdf } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { Alert, Badge, Button, ConfirmButton, Field, Flash, Loading, Switch, useFlash } from '../../components/ui.jsx';
import { PdfButtons } from '../../components/Media.jsx';
import { BatchPicker, NoBatches, PageHead, useBatchChoice, useStaffBatches } from './shared.jsx';

function FileCell({ lesson, field, label, canUpload, onChanged, flash }) {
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
    <div className="row" style={{ gap: 6 }}>
      <span className="small" style={{ fontWeight: 800, minWidth: 84 }}>{label}</span>
      {path ? <PdfButtons path={path} label="Open" small /> : <Badge tone="grey">No PDF</Badge>}
      {canUpload ? (
        <>
          <label className="btn btn-outline btn-sm" aria-busy={busy ? 'true' : undefined}>
            {busy ? <span className="spin dark" aria-hidden="true" /> : null}{path ? 'Replace' : 'Upload'}
            <input type="file" accept="application/pdf" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {path ? <ConfirmButton onConfirm={remove}>Remove</ConfirmButton> : null}
        </>
      ) : null}
    </div>
  );
}

export default function StaffLibrary() {
  const { can, isAdmin } = useAuth();
  const batches = useStaffBatches();
  const [batch, choose] = useBatchChoice(batches.data);
  const [msg, flash] = useFlash();
  const [newLesson, setNewLesson] = useState({});
  const d = useLoad(async () => {
    const [mods, lessons] = await Promise.all([
      supabase.from('modules').select('*').order('sort').then(must),
      supabase.from('lessons').select('*').order('sort').then(must),
    ]);
    return { mods: mods || [], lessons: lessons || [] };
  }, []);
  const u = useLoad(async () => (batch ? new Set((must(await supabase.from('lesson_unlocks').select('lesson_id').eq('batch_id', batch.id)) || []).map((x) => x.lesson_id)) : new Set()), [batch?.id]);
  if ((d.loading && !d.data) || (batches.loading && !batches.data)) return <Loading />;
  if (d.error || batches.error) return <Alert kind="error">{d.error || batches.error}</Alert>;
  const canLock = batch && can('library', batch.id);
  const canUpload = can('upload');
  const open = u.data || new Set();

  const setOpen = async (ids, on) => {
    const { error } = on
      ? await supabase.from('lesson_unlocks').upsert(ids.map((id) => ({ batch_id: batch.id, lesson_id: id })), { onConflict: 'batch_id,lesson_id' })
      : await supabase.from('lesson_unlocks').delete().eq('batch_id', batch.id).in('lesson_id', ids);
    if (error) flash('error', error.message); else u.reload();
  };
  const addLesson = async (m) => {
    const title = (newLesson[m.id] || '').trim();
    if (!title) return;
    const sort = d.data.lessons.filter((l) => l.module_id === m.id).length + 1;
    const { error } = await supabase.from('lessons').insert({ module_id: m.id, title, sort });
    if (error) return flash('error', error.message);
    setNewLesson({ ...newLesson, [m.id]: '' }); flash('success', `Lesson added to ${m.title}.`); d.reload();
  };
  const delLesson = async (l) => {
    const { error } = await supabase.from('lessons').delete().eq('id', l.id);
    if (error) return flash('error', error.message);
    const paths = [l.lesson_path, l.exercise_path].filter(Boolean);
    if (paths.length) await supabase.storage.from('materials').remove(paths);
    flash('success', 'Lesson removed.'); d.reload();
  };

  return (
    <>
      <PageHead title="Course library" sub="Open lessons for a batch when the class reaches them. Students of that batch see only the open lessons.">
        <BatchPicker batches={batches.data} batch={batch} onChange={choose} label="Lock / unlock for" />
      </PageHead>
      <Flash msg={msg} />
      {!batches.data.length ? <NoBatches /> : null}
      {batch && !canLock ? <Alert kind="info">You can view the library. Ask a main admin if you need to lock or unlock lessons.</Alert> : null}
      {d.data.mods.map((m, i) => {
        const ls = d.data.lessons.filter((l) => l.module_id === m.id);
        const n = ls.filter((l) => open.has(l.id)).length;
        return (
          <details key={m.id} className="module" open={i === 0 || undefined}>
            <summary><span>{m.title} <span className="muted small">· {batch ? `${n} of ${ls.length} open for ${batch.name}` : `${ls.length} lessons`}</span></span></summary>
            <div className="module-body">
              {canLock ? <div className="row"><Button variant="outline" size="sm" onClick={() => setOpen(ls.map((l) => l.id), true)}>Open all</Button><Button variant="outline" size="sm" onClick={() => setOpen(ls.map((l) => l.id), false)}>Lock all</Button></div> : null}
              {ls.map((l, j) => (
                <div key={l.id} className="item">
                  <div className="item-top">
                    <p className="item-title">{j + 1}. {l.title}</p>
                    <div className="row">
                      {batch ? <><Switch checked={open.has(l.id)} disabled={!canLock} onChange={(v) => setOpen([l.id], v)} label={`Open “${l.title}” for ${batch.name}`} /><span className="small" style={{ fontWeight: 800 }}>{open.has(l.id) ? 'Open' : 'Locked'}</span></> : null}
                      {isAdmin ? <ConfirmButton confirmText="Delete lesson" onConfirm={() => delLesson(l)}>Delete</ConfirmButton> : null}
                    </div>
                  </div>
                  <FileCell lesson={l} field="lesson_path" label="Lesson PDF" canUpload={canUpload} onChanged={d.reload} flash={flash} />
                  <FileCell lesson={l} field="exercise_path" label="Exercises" canUpload={canUpload} onChanged={d.reload} flash={flash} />
                </div>
              ))}
              {isAdmin ? (
                <div className="row" style={{ alignItems: 'flex-end' }}>
                  <Field label="New lesson title" value={newLesson[m.id] || ''} onChange={(e) => setNewLesson({ ...newLesson, [m.id]: e.target.value })} className="grow" />
                  <Button variant="dark" onClick={() => addLesson(m)}>Add lesson</Button>
                </div>
              ) : null}
            </div>
          </details>
        );
      })}
    </>
  );
}
