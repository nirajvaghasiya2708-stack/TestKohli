import React, { useMemo, useState } from 'react';
import { callFunction, supabase } from '../../lib/supabase.js';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, money, waLink } from '../../lib/format.js';
import { Alert, Badge, Button, Card, ConfirmButton, Empty, Field, Flash, Loading, Modal, Pager, useFlash } from '../../components/ui.jsx';
import { PageHead, batchLabel } from './shared.jsx';

const TONE = { paid: 'green', pending: 'amber', cancelled: 'grey' };

function AddEnrollment({ student, batches, onDone }) {
  const [f, setF] = useState({ plan: 'p1', batch_id: batches[0]?.id || '', amount: '', note: '' });
  const [st, setSt] = useState({ busy: false, err: '' });
  const save = async () => {
    if (!f.batch_id) return setSt({ busy: false, err: 'Choose a batch' });
    setSt({ busy: true, err: '' });
    const { error } = await supabase.from('enrollments').insert({ student_id: student.id, plan: f.plan, batch_id: f.batch_id, status: 'paid', paid_at: new Date().toISOString(), amount_cents: Math.round(Number(f.amount || 0) * 100), note: f.note || 'Added by admin' });
    if (error) return setSt({ busy: false, err: error.message });
    onDone();
  };
  return (
    <div className="stack">
      <p>Use this when {student.full_name || student.email} paid another way (e-Transfer, cash).</p>
      <div className="form-grid">
        <Field label="Course" as="select" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}><option value="p1">{PLAN_INFO.p1.short}</option><option value="p2">{PLAN_INFO.p2.short}</option></Field>
        <Field label="Batch" as="select" value={f.batch_id} onChange={(e) => setF({ ...f, batch_id: e.target.value })}>{batches.map((b) => <option key={b.id} value={b.id}>{batchLabel(b)}</option>)}</Field>
        <Field label="Amount paid (CAD)" type="number" min="0" step="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      </div>
      <Field label="Note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Paid by e-Transfer on Dec 18" />
      <Alert kind="error">{st.err}</Alert>
      <Button busy={st.busy} onClick={save} style={{ alignSelf: 'flex-start' }}>Add as paid</Button>
    </div>
  );
}

export default function AdminStudents() {
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(1);
  const PAGE = 20;
  const [add, setAdd] = useState(null);
  const [msg, flash] = useFlash();
  const d = useLoad(async () => {
    const [people, enr, batches] = await Promise.all([
      supabase.from('profiles').select('*').eq('role', 'student').order('created_at', { ascending: false }).then(must),
      supabase.from('enrollments').select('*').order('created_at', { ascending: false }).then(must),
      supabase.from('batches').select('*').order('sort').order('start_time').then(must),
    ]);
    return { people: people || [], enr: enr || [], batches: batches || [] };
  }, []);
  const list = useMemo(() => {
    if (!d.data) return [];
    const s = q.trim().toLowerCase();
    const paying = new Set(d.data.enr.filter((e) => e.status === 'paid').map((e) => e.student_id));
    const out = d.data.people.filter((p) => (!s || [p.full_name, p.email, p.phone, p.whatsapp].some((v) => String(v || '').toLowerCase().includes(s)))
      && (show === 'all' || (show === 'paying' && paying.has(p.id) && !p.suspended) || (show === 'notpaid' && !paying.has(p.id) && !p.suspended) || (show === 'suspended' && p.suspended)));
    if (sort === 'name') out.sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
    else if (sort === 'old') out.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return out;
  }, [d.data, q, show, sort]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * PAGE, cur * PAGE);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const bmap = Object.fromEntries(d.data.batches.map((b) => [b.id, b]));
  const upd = async (e, vals, okText) => {
    const { error } = await supabase.from('enrollments').update(vals).eq('id', e.id);
    if (error) flash('error', error.message); else { flash('success', okText); d.reload(); }
  };
  const suspend = async (p, on) => {
    const { error } = await callFunction('admin-users', { action: 'suspend', user_id: p.id, suspended: on });
    if (error) flash('error', error.message); else { flash('success', on ? `${p.full_name || p.email} is suspended. They can't log in or see any course content.` : `${p.full_name || p.email} can use their account again.`); d.reload(); }
  };
  return (
    <>
      <PageHead title="Students" sub={`${d.data.people.length} student accounts · ${new Set(d.data.enr.filter((e) => e.status === 'paid').map((e) => e.student_id)).size} paying`} />
      <div className="form-grid">
        <Field label="Search by name, email or phone" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Field label="Show" as="select" value={show} onChange={(e) => { setShow(e.target.value); setPage(1); }}>
          <option value="all">All students</option><option value="paying">Paying</option><option value="notpaid">Not paid yet</option><option value="suspended">Suspended</option>
        </Field>
        <Field label="Sort by" as="select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name A–Z</option>
        </Field>
      </div>
      <Flash msg={msg} />
      <Pager page={cur} total={list.length} size={PAGE} onPage={(n) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }} label="students" />
      {!list.length ? <Empty title="No students found" /> : shown.map((p) => {
        const es = d.data.enr.filter((e) => e.student_id === p.id);
        return (
          <Card key={p.id}>
            <div className="row-between">
              <div style={{ minWidth: 0 }}><p className="item-title" style={{ fontSize: 18 }}>{p.full_name || '(no name)'} {p.suspended ? <Badge tone="red">Suspended</Badge> : null}</p><p className="item-sub">{p.email}{p.phone ? ` · ${p.phone}` : ''} · joined {new Date(p.created_at).toLocaleDateString('en-CA')}</p></div>
              <div className="row">
                {p.whatsapp || p.phone ? <a className="btn btn-outline btn-sm" href={waLink(p.whatsapp || p.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
                <a className="btn btn-outline btn-sm" href={`mailto:${p.email}`}>Email</a>
                <Button variant="dark" size="sm" onClick={() => setAdd(p)}>+ Add enrolment</Button>
                {p.suspended
                  ? <Button variant="outline" size="sm" onClick={() => suspend(p, false)}>Reactivate</Button>
                  : <ConfirmButton confirmText="Yes, suspend" onConfirm={() => suspend(p, true)}>Suspend</ConfirmButton>}
              </div>
            </div>
            {es.length ? es.map((e) => (
              <div key={e.id} className="item">
                <div className="item-top">
                  <div><b>{PLAN_INFO[e.plan]?.name}</b><p className="item-sub">{money(e.amount_cents)} · {new Date(e.paid_at || e.created_at).toLocaleDateString('en-CA')}{e.note ? ` · ${e.note}` : ''}</p></div>
                  <Badge tone={TONE[e.status]}>{e.status === 'paid' ? 'Paid' : e.status === 'pending' ? 'Not paid yet' : 'Cancelled'}</Badge>
                </div>
                <div className="row">
                  <label className="batch-pick"><span className="small" style={{ fontWeight: 800 }}>Batch</span>
                    <select value={e.batch_id || ''} onChange={(ev) => upd(e, { batch_id: ev.target.value }, `Moved to ${bmap[ev.target.value]?.name}.`)} aria-label={`Batch for ${p.full_name}`}>
                      {!e.batch_id ? <option value="">—</option> : null}
                      {d.data.batches.map((b) => <option key={b.id} value={b.id}>{batchLabel(b)}</option>)}
                    </select></label>
                  {e.status !== 'paid' ? <Button size="sm" variant="outline" onClick={() => upd(e, { status: 'paid', paid_at: new Date().toISOString(), note: e.note || 'Marked paid by admin' }, 'Marked as paid.')}>Mark as paid</Button> : null}
                  {e.status !== 'cancelled' ? <ConfirmButton confirmText="Yes, cancel" onConfirm={() => upd(e, { status: 'cancelled' }, 'Enrolment cancelled. The seat is free again.')}>Cancel enrolment</ConfirmButton> : null}
                </div>
              </div>
            )) : <p className="muted small">No enrolments yet.</p>}
          </Card>
        );
      })}
      {list.length > PAGE ? <Pager page={cur} total={list.length} size={PAGE} onPage={(n) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }} label="students" /> : null}
      <Modal open={!!add} title={`Add enrolment · ${add?.full_name || ''}`} onClose={() => setAdd(null)}>
        {add ? <AddEnrollment student={add} batches={d.data.batches} onDone={() => { setAdd(null); flash('success', 'Enrolment added.'); d.reload(); }} /> : null}
      </Modal>
    </>
  );
}
