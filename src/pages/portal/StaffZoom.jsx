// "Zoom class" tab, in the approved prototype's design: Zoom link, meeting ID, passcode and note for the batch chosen at the top.
import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useBatchChoice, useStaffBatches } from './shared.jsx';

const lbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800' };
const inp = { fontSize: '16px', fontWeight: '500', padding: '12px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC', color: '#0E2350', fontFamily: 'inherit' };

export default function StaffZoom() {
  const { can } = useAuth();
  const list = useStaffBatches();
  const [batch] = useBatchChoice(list.data);
  const [z, setZ] = useState(null);
  const [st, setSt] = useState({ busy: false, text: '', ok: true });
  useEffect(() => {
    if (!batch) return undefined;
    let alive = true; setZ(null); setSt({ busy: false, text: '', ok: true });
    supabase.from('batch_private').select('*').eq('batch_id', batch.id).maybeSingle().then(({ data }) => alive && setZ(data || { batch_id: batch.id, zoom_link: '', meeting_id: '', passcode: '', next_class_note: '' }));
    return () => { alive = false; };
  }, [batch?.id]);
  if (list.loading && !list.data) return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>;
  if (!batch) return <p role="alert" style={{ background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>You are not assigned to a batch yet. Ask a main admin to add you to one in Team &amp; access.</p>;
  const editable = can('zoom', batch.id);
  const set = (k) => (e) => setZ({ ...z, [k]: e.target.value });
  const save = async () => {
    if (z.zoom_link && !/^https:\/\//.test(z.zoom_link.trim())) { setSt({ busy: false, text: 'The Zoom link should start with https://', ok: false }); return; }
    setSt({ busy: true, text: '', ok: true });
    const { error } = await supabase.from('batch_private').upsert({ batch_id: batch.id, zoom_link: z.zoom_link.trim(), meeting_id: z.meeting_id.trim(), passcode: z.passcode.trim(), next_class_note: z.next_class_note.trim() }, { onConflict: 'batch_id' });
    setSt({ busy: false, text: error ? error.message : 'Saved. Students of this batch see it now.', ok: !error });
  };
  return (
    <section style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
      <p style={{ color: '#415276' }}>Zoom details for <b>{batch.name}</b>. Students in this batch see them on the "Join on Zoom" button in their portal. Pick another batch at the top to change its link.</p>
      {!z ? <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p> : (
        <>
          <label style={lbl}>Zoom meeting link<input type="url" value={z.zoom_link} onChange={set('zoom_link')} disabled={!editable} placeholder="https://us02web.zoom.us/j/1234567890" style={inp} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '12px' }}>
            <label style={lbl}>Meeting ID<input type="text" value={z.meeting_id} onChange={set('meeting_id')} disabled={!editable} placeholder="123 4567 8901" style={inp} /></label>
            <label style={lbl}>Passcode<input type="text" value={z.passcode} onChange={set('passcode')} disabled={!editable} placeholder="e.g. FWK2026" style={inp} /></label>
          </div>
          <label style={lbl}>Next class note (optional)<input type="text" value={z.next_class_note} onChange={set('next_class_note')} disabled={!editable} placeholder="e.g. No class on Dec 25" style={inp} /></label>
          <p style={{ color: '#5C677E', fontSize: '14px' }}>Tip: use one recurring Zoom meeting per batch so the link never changes. Leave the note empty to show the batch days and time.</p>
          {editable ? <button type="button" onClick={save} disabled={st.busy} style={{ cursor: 'pointer', alignSelf: 'flex-start', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '12px 20px', borderRadius: '12px', opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Saving…' : 'Save Zoom details'}</button>
            : <p style={{ color: '#5C677E', fontSize: '14px' }}>Only a main admin can change this batch's Zoom link.</p>}
          {st.text ? <p role={st.ok ? 'status' : 'alert'} style={{ color: st.ok ? '#1E7A3C' : '#B3261E', fontWeight: '700' }}>{st.text}</p> : null}
        </>
      )}
    </section>
  );
}
