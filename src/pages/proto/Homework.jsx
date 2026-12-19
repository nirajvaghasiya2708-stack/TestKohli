// Homework pieces in the prototype's style: file list (PDF / photo / voice), voice recorder,
// the student's hand-in form, and the status chip.
import React, { useEffect, useRef, useState } from 'react';
import { signedUrl, supabase, uploadHomeworkFile } from '../../lib/supabase.js';

export const HW_STATUS = {
  none: ['NOT HANDED IN', '#F1F4F9', '#415276'],
  submitted: ['SUBMITTED · WAITING FOR REVIEW', '#EAF1FC', '#2B4C8C'],
  reviewed: ['REVIEWED', '#E6F4EA', '#1E7A3C'],
  redo: ['PLEASE REDO', '#FBEAEB', '#A81E2C'],
};
export function HwChip({ status, short }) {
  const s = HW_STATUS[status] || HW_STATUS.none;
  const label = short ? ({ submitted: 'TO REVIEW', none: 'NOT HANDED IN' }[status] || s[0]) : s[0];
  return <span className="pk-hwchip" style={{ display: 'inline-block', fontSize: '11px', fontWeight: '800', letterSpacing: '0.06em', padding: '3px 8px', borderRadius: '999px', background: s[1], color: s[2] }}>{label}</span>;
}

const safe = (n) => String(n || 'file').normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80) || 'file';
export const hwPath = (batchId, studentId, lessonId, name, prefix = '') => `homework/${batchId}/${studentId}/${lessonId}/${prefix}${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe(name)}`;
const kindOf = (f) => (/^image\//.test(f.type) ? 'image' : /^audio\//.test(f.type) ? 'audio' : 'pdf');
const sizeTxt = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Shows saved files: photos as pictures, recordings as players, PDFs as an Open button. */
export function FileList({ files, onRemove }) {
  const [urls, setUrls] = useState({});
  const key = (files || []).map((f) => f.path).join('|');
  useEffect(() => {
    let alive = true;
    (async () => {
      const out = {};
      for (const f of files || []) { if (f.path && !f.local) { try { out[f.path] = await signedUrl(f.path); } catch { /* shown as unavailable */ } } }
      if (alive) setUrls(out);
    })();
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!files?.length) return null;
  return (
    <div className="pk-hwfiles" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {files.map((f, i) => {
        const url = f.local || urls[f.path]; const k = kindOf(f);
        return (
          <div key={f.path || f.name + i} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', border: '1px solid #E2E6EE', borderRadius: '12px', padding: '8px 10px', background: '#FFFFFF' }}>
            {k === 'image' && url ? <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={f.name} style={{ width: '72px', height: '72px', objectFit: 'cover', borderRadius: '8px', display: 'block', background: '#F1F4F9' }} /></a> : null}
            <div style={{ flex: '1 1 160px', minWidth: '0' }}>
              <p style={{ fontWeight: '800', fontSize: '14px', overflowWrap: 'anywhere' }}>{k === 'audio' ? '🎙 ' : k === 'image' ? '' : '📄 '}{f.name}</p>
              <p style={{ fontSize: '12px', color: '#5C677E' }}>{k === 'audio' ? 'Voice recording' : k === 'image' ? 'Photo' : 'PDF'}{f.size ? ` · ${sizeTxt(f.size)}` : ''}</p>
              {k === 'audio' && url ? <audio controls preload="none" src={url} style={{ width: '100%', maxWidth: '320px', marginTop: '4px' }} /> : null}
            </div>
            {k === 'pdf' && url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', background: '#0E2350', color: '#FFFFFF', fontWeight: '800', padding: '0 14px', borderRadius: '10px' }}>Open PDF</a> : null}
            {k === 'image' && url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', textDecoration: 'none', color: '#2B4C8C', fontWeight: '800', padding: '0 6px' }}>Open photo</a> : null}
            {!url ? <span style={{ fontSize: '12px', color: '#5C677E', fontWeight: '700' }}>Loading…</span> : null}
            {onRemove ? <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`} style={{ cursor: 'pointer', background: 'transparent', border: '0', color: '#C92636', fontWeight: '800', minHeight: '44px', padding: '0 8px' }}>Remove</button> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Records a voice answer with the phone or computer microphone. */
export function Recorder({ onDone }) {
  const [st, setSt] = useState({ on: false, secs: 0, err: '' });
  const rec = useRef(null); const timer = useRef(null); const chunks = useRef([]);
  useEffect(() => () => { clearInterval(timer.current); try { rec.current?.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ } }, []);
  const supported = typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  if (!supported) return <p style={{ fontSize: '13px', color: '#5C677E' }}>To send a voice answer on this device, record it with your phone's voice recorder app and add the file above.</p>;
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
      const r = new window.MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = (r.mimeType || type || 'audio/webm').split(';')[0];
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunks.current, { type: mime });
        onDone(new File([blob], `voice-answer.${ext}`, { type: mime }));
      };
      r.start(); rec.current = r;
      setSt({ on: true, secs: 0, err: '' });
      timer.current = setInterval(() => setSt((x) => { if (x.secs + 1 >= 600) { r.state === 'recording' && r.stop(); clearInterval(timer.current); return { ...x, on: false }; } return { ...x, secs: x.secs + 1 }; }), 1000);
    } catch (e) { setSt({ on: false, secs: 0, err: 'The microphone could not be used. Allow microphone access in your browser, or add a recording file instead.' }); }
  };
  const stop = () => { clearInterval(timer.current); if (rec.current?.state === 'recording') rec.current.stop(); setSt({ on: false, secs: 0, err: '' }); };
  const mm = `${Math.floor(st.secs / 60)}:${String(st.secs % 60).padStart(2, '0')}`;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
      {!st.on ? <button type="button" onClick={start} style={{ cursor: 'pointer', background: '#FFFFFF', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>🎙 Record a voice answer</button>
        : <button type="button" onClick={stop} style={{ cursor: 'pointer', background: '#C92636', border: '0', color: '#FFFFFF', fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>■ Stop recording · {mm}</button>}
      {st.on ? <span role="status" style={{ fontSize: '13px', fontWeight: '800', color: '#C92636' }}>Recording… speak now</span> : null}
      {st.err ? <p role="alert" style={{ fontSize: '13px', color: '#C92636', fontWeight: '700', flex: '1 1 100%' }}>{st.err}</p> : null}
    </div>
  );
}

/** The student's hand-in form for one exercise (inside a pop-up). item = { lessonId, batchId } */
export function HomeworkForm({ item, sub, userId, onSaved }) {
  const locked = sub?.status === 'reviewed';
  const [text, setText] = useState(sub?.text_answer || '');
  const [kept, setKept] = useState(sub?.files || []);
  const [added, setAdded] = useState([]);
  const [st, setSt] = useState({ busy: false, err: '' });
  const addFiles = (list) => {
    const arr = Array.from(list || []);
    if (kept.length + added.length + arr.length > 10) { setSt({ busy: false, err: 'You can send up to 10 files.' }); return; }
    setSt({ busy: false, err: '' });
    setAdded((a) => [...a, ...arr.map((f) => ({ file: f, name: f.name, type: f.type || '', size: f.size, local: URL.createObjectURL(f) }))]);
  };
  const send = async () => {
    if (!text.trim() && !kept.length && !added.length) { setSt({ busy: false, err: 'Add a file, a recording or a typed answer first.' }); return; }
    setSt({ busy: true, err: '' });
    const uploaded = [];
    try {
      for (const a of added) uploaded.push(await uploadHomeworkFile(hwPath(item.batchId, userId, item.lessonId, a.name), a.file));
      const files = [...kept, ...uploaded];
      const { data, error } = await supabase.rpc('submit_homework', { p_lesson: item.lessonId, p_batch: item.batchId, p_text: text, p_files: files });
      if (error) throw new Error(error.message);
      const gone = (sub?.files || []).filter((f) => !kept.some((k) => k.path === f.path)).map((f) => f.path);
      if (gone.length) await supabase.storage.from('materials').remove(gone);
      onSaved(Array.isArray(data) ? data[0] : data);
    } catch (e) {
      if (uploaded.length) await supabase.storage.from('materials').remove(uploaded.map((u) => u.path));
      setSt({ busy: false, err: e.message });
    }
  };
  const box = { background: '#F1F4F9', borderRadius: '14px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}><HwChip status={sub?.status || 'none'} />{sub?.submitted_at ? <span style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>Sent {new Date(sub.submitted_at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</span> : null}</div>
      <p style={{ color: '#415276', fontSize: '14px' }}>Do the exercise PDF, then send your work here: a PDF, photos of your notebook, a voice recording or a typed answer.</p>
      {sub && (sub.status === 'reviewed' || sub.status === 'redo') ? (
        <div style={{ ...box, background: sub.status === 'redo' ? '#FBEAEB' : '#E6F4EA' }}>
          <p style={{ fontWeight: '800', color: sub.status === 'redo' ? '#A81E2C' : '#1E7A3C' }}>{sub.status === 'redo' ? 'Your teacher asked you to redo it' : 'Your teacher reviewed it'}</p>
          {sub.comment ? <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: '#0E2350' }}>{sub.comment}</p> : null}
          <FileList files={sub.review_files} />
        </div>
      ) : null}
      {locked ? (
        <>
          {sub.text_answer ? <div style={box}><p style={{ fontSize: '12px', fontWeight: '800', color: '#5C677E' }}>YOUR ANSWER</p><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{sub.text_answer}</p></div> : null}
          <FileList files={sub.files} />
        </>
      ) : (
        <>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' }}>Typed answer (optional)
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} rows={5} placeholder="Write your answer here…" style={{ fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC', resize: 'vertical', fontFamily: 'inherit', color: '#0E2350' }} />
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontWeight: '700', fontSize: '14px' }}>Files: PDF, photos of your notebook, or a voice recording</span>
            <label className="pk-hwadd" style={{ position: 'relative', alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: '44px', cursor: 'pointer', background: '#0E2350', color: '#FFFFFF', fontWeight: '800', padding: '10px 16px', borderRadius: '12px', overflow: 'hidden' }}>+ Add files
              <input type="file" multiple accept="application/pdf,.pdf,image/*,audio/*,.m4a,.mp3,.wav,.ogg,.webm,.aac" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} aria-label="Add files" />
            </label>
            <Recorder onDone={(f) => addFiles([f])} />
            <p style={{ fontSize: '12px', color: '#5C677E' }}>Up to 10 files, 20 MB each.</p>
          </div>
          <FileList files={[...kept, ...added]} onRemove={(i) => { if (i < kept.length) setKept(kept.filter((_, j) => j !== i)); else setAdded(added.filter((_, j) => j !== i - kept.length)); }} />
          {st.err ? <p role="alert" style={{ color: '#C92636', fontWeight: '700' }}>{st.err}</p> : null}
          <button type="button" onClick={send} disabled={st.busy} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '17px', padding: '15px', borderRadius: '12px', opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Sending…' : sub ? 'Send again' : 'Hand in homework'}</button>
          <p style={{ fontSize: '12px', color: '#5C677E', textAlign: 'center' }}>Only you, your tutor and the French with Kohli team can see your homework.</p>
        </>
      )}
    </div>
  );
}
