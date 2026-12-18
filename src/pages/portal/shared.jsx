import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { addMinutes, fmtClock } from '../../lib/format.js';
import { Alert } from '../../components/ui.jsx';

export const batchLabel = (b) => (b ? `${b.name} · ${fmtClock(b.start_time)}–${fmtClock(addMinutes(b.start_time, b.duration_min))} ET` : '');

/** Batches the current staff member works with (admins: all; tutors: only their own). */
export function useStaffBatches() {
  const { isAdmin, staff, profile } = useAuth();
  return useLoad(async () => {
    const all = must(await supabase.from('batches').select('*').order('sort').order('start_time')) || [];
    return isAdmin ? all : all.filter((b) => staff.batchIds.includes(b.id));
  }, [profile?.id, isAdmin, staff.batchIds.join(',')]);
}

/** Remembers the selected batch across tabs. The BATCH menu at the top of the portal changes it for every screen. */
export function useBatchChoice(batches) {
  const read = () => { try { return localStorage.getItem('fwk-batch') || ''; } catch { return ''; } };
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    window.addEventListener('fwk-batch', on);
    return () => window.removeEventListener('fwk-batch', on);
  }, []);
  useEffect(() => {
    if (!batches?.length) return;
    if (!batches.some((b) => b.id === id)) setId(batches[0].id);
  }, [batches, id]);
  const choose = (v) => { setId(v); try { localStorage.setItem('fwk-batch', v); } catch { /* ignore */ } window.dispatchEvent(new Event('fwk-batch')); };
  const batch = useMemo(() => (batches || []).find((b) => b.id === id) || null, [batches, id]);
  return [batch, choose];
}

export function BatchPicker({ batches, batch, onChange, label = 'Batch', show = false }) {
  if (!show || !batches?.length) return null;
  return (
    <label className="batch-pick">
      <span style={{ fontWeight: 800, fontSize: 14 }}>{label}</span>
      <select value={batch?.id || ''} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {batches.map((b) => <option key={b.id} value={b.id}>{batchLabel(b)}{b.active ? '' : ' (closed)'}</option>)}
      </select>
    </label>
  );
}

export function NoBatches() {
  const { isAdmin } = useAuth();
  return isAdmin
    ? <Alert kind="info">There are no batches yet. Add one in the Batches tab.</Alert>
    : <Alert kind="warn">You are not assigned to a batch yet. Ask a main admin to add you to one.</Alert>;
}

export function PageHead({ title, sub, children }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
      {sub ? <p style={{ color: '#415276', flex: '1 1 320px' }}>{sub}</p> : <span />}
      {children ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>{children}</div> : null}
    </div>
  );
}
