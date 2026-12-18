import React, { useState } from 'react';
import { callFunction, supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { useLoad, must } from '../../lib/useLoad.js';
import { isEmail } from '../../lib/format.js';
import { Alert, Badge, Button, Card, Check, ConfirmButton, Field, Flash, Loading, Modal, Switch, useFlash } from '../../components/ui.jsx';
import { PageHead } from './shared.jsx';

const PERMS = [
  ['library', 'Lock / unlock A1–B2 lessons and exercises for their batch'],
  ['upload', 'Edit modules: add or remove lesson and exercise PDFs'],
  ['zoom', 'Edit the Zoom link of their batch'],
  ['roster', 'See the student list and progress of their batch'],
  ['tasks', 'Post daily tasks (PDFs, YouTube videos) for their batch'],
];

function AddMember({ batches, role: initialRole, onDone }) {
  const [f, setF] = useState({ full_name: '', email: '', password: '', role: initialRole });
  const [sel, setSel] = useState(new Set());
  const [st, setSt] = useState({ busy: false, err: '' });
  const save = async () => {
    if (!f.full_name.trim() || !isEmail(f.email)) return setSt({ busy: false, err: 'Enter a name and a valid email' });
    setSt({ busy: true, err: '' });
    const { data, error } = await callFunction('admin-users', { action: 'create', ...f, batch_ids: [...sel] });
    if (error) return setSt({ busy: false, err: error.message });
    onDone(data.existing ? `${f.full_name} already had an account and is now on the team.` : `${f.full_name} can now log in with ${f.email} and the temporary password.`);
  };
  return (
    <div className="stack">
      <div className="form-grid">
        <Field label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
        <Field label="Email (their login)" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="Temporary password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} hint="At least 8 characters. Not needed if they already have a student account." />
        <Field label="Role" as="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="tutor">Tutor</option><option value="admin">Main admin (full access)</option></Field>
      </div>
      {f.role === 'tutor' ? (
        <div className="stack" style={{ gap: 6 }}>
          <p style={{ fontWeight: 800 }}>Batches they teach</p>
          <div className="chips">{batches.map((b) => <Check key={b.id} checked={sel.has(b.id)} onChange={(v) => { const n = new Set(sel); if (v) n.add(b.id); else n.delete(b.id); setSel(n); }}>{b.name}</Check>)}</div>
          <p className="muted small">New tutors start with all five permissions switched on. Change them any time.</p>
        </div>
      ) : null}
      <Alert kind="error">{st.err}</Alert>
      <Button busy={st.busy} onClick={save} style={{ alignSelf: 'flex-start' }}>Add to team</Button>
    </div>
  );
}

export default function AdminTeam() {
  const { profile } = useAuth();
  const [add, setAdd] = useState(null);
  const [pwFor, setPwFor] = useState(null);
  const [preview, setPreview] = useState(null);
  const [pw, setPw] = useState('');
  const [msg, flash] = useFlash();
  const d = useLoad(async () => {
    const [staff, batches, links, perms] = await Promise.all([
      supabase.from('profiles').select('*').in('role', ['admin', 'tutor']).order('full_name').then(must),
      supabase.from('batches').select('*').order('sort').order('start_time').then(must),
      supabase.from('batch_tutors').select('*').then(must),
      supabase.from('tutor_permissions').select('*').then(must),
    ]);
    return { staff: staff || [], batches: batches || [], links: links || [], perms: Object.fromEntries((perms || []).map((p) => [p.tutor_id, p])) };
  }, []);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const admins = d.data.staff.filter((x) => x.role === 'admin');
  const tutors = d.data.staff.filter((x) => x.role === 'tutor');
  const toggleBatch = async (t, b, v) => {
    const { error } = v ? await supabase.from('batch_tutors').insert({ batch_id: b.id, tutor_id: t.id }) : await supabase.from('batch_tutors').delete().eq('batch_id', b.id).eq('tutor_id', t.id);
    if (error) flash('error', error.message); else d.reload();
  };
  const setPerm = async (t, k, v) => {
    const cur = d.data.perms[t.id] || { tutor_id: t.id, library: false, upload: false, zoom: false, roster: false, tasks: false };
    const { error } = await supabase.from('tutor_permissions').upsert({ ...cur, [k]: v }, { onConflict: 'tutor_id' });
    if (error) flash('error', error.message); else d.reload();
  };
  const remove = async (x) => {
    const { error } = await callFunction('admin-users', { action: 'remove', user_id: x.id });
    if (error) flash('error', error.message); else { flash('success', `${x.full_name} was removed from the team. Their account is now a normal student account.`); d.reload(); }
  };
  const setPassword = async () => {
    const { error } = await callFunction('admin-users', { action: 'set_password', user_id: pwFor.id, password: pw });
    if (error) flash('error', error.message); else { flash('success', `New password set for ${pwFor.full_name}.`); setPwFor(null); setPw(''); }
  };
  return (
    <>
      <PageHead title="Team & access" sub="Main admins can do everything. Tutors only see the batches you give them and only the tools you switch on. Tutors never see payments, consultations or this page." />
      <Flash msg={msg} />
      <Card title={`Main admins · ${admins.length} of 3`} actions={admins.length < 3 ? <Button variant="outline" size="sm" onClick={() => setAdd('admin')}>+ Add main admin</Button> : null}>
        {admins.map((a) => (
          <div key={a.id} className="item"><div className="item-top">
            <div><p className="item-title">{a.full_name || a.email} {a.id === profile.id ? <Badge tone="blue">You</Badge> : null}</p><p className="item-sub">{a.email} · full access</p></div>
            {a.id !== profile.id ? <ConfirmButton confirmText="Yes, remove" onConfirm={() => remove(a)}>Remove</ConfirmButton> : null}
          </div></div>
        ))}
      </Card>
      <Card title="Tutors" actions={<Button size="sm" onClick={() => setAdd('tutor')}>+ Add tutor</Button>}>
        {!tutors.length ? <p className="muted">No tutors yet.</p> : tutors.map((t) => {
          const mine = new Set(d.data.links.filter((l) => l.tutor_id === t.id).map((l) => l.batch_id));
          const p = d.data.perms[t.id] || {};
          return (
            <div key={t.id} className="item">
              <div className="item-top">
                <div style={{ minWidth: 0 }}><p className="item-title">{t.full_name || t.email}</p><p className="item-sub">{t.email} · tutor</p></div>
                <div className="row"><Button variant="outline" size="sm" onClick={() => setPreview(t)}>See their view</Button><Button variant="outline" size="sm" onClick={() => { setPwFor(t); setPw(''); }}>Set password</Button><ConfirmButton confirmText="Yes, remove" onConfirm={() => remove(t)}>Remove</ConfirmButton></div>
              </div>
              <p style={{ fontWeight: 800, fontSize: 14 }}>Batches they teach</p>
              <div className="chips">{d.data.batches.map((b) => <Check key={b.id} checked={mine.has(b.id)} onChange={(v) => toggleBatch(t, b, v)}>{b.name}</Check>)}</div>
              {!mine.size ? <p className="field-error">No batch yet: this tutor can log in but sees no students or content.</p> : null}
              <p style={{ fontWeight: 800, fontSize: 14 }}>What they can do</p>
              {PERMS.map(([k, label]) => (
                <div key={k} className="row-between" style={{ borderTop: '1px solid var(--line-2)' }}>
                  <span className="small" style={{ minWidth: 0, flex: '1 1 200px' }}>{label}</span>
                  <Switch checked={!!p[k]} onChange={(v) => setPerm(t, k, v)} label={`${label} for ${t.full_name}`} />
                </div>
              ))}
            </div>
          );
        })}
      </Card>
      <Modal open={!!add} title={add === 'admin' ? 'Add a main admin' : 'Add a tutor'} onClose={() => setAdd(null)} wide>
        {add ? <AddMember role={add} batches={d.data.batches} onDone={(m) => { setAdd(null); flash('success', m); d.reload(); }} /> : null}
      </Modal>
      <Modal open={!!preview} title={`What ${preview?.full_name || 'this tutor'} sees`} onClose={() => setPreview(null)}>
        {preview ? (() => {
          const mine = d.data.batches.filter((b) => d.data.links.some((l) => l.tutor_id === preview.id && l.batch_id === b.id));
          const p = d.data.perms[preview.id] || {};
          const tabs = ['My batches', 'Daily tasks', 'Course library', 'My account'];
          return (
            <div className="stack">
              <div><p style={{ fontWeight: 800 }}>Portal tabs</p><div className="chips">{tabs.map((x) => <span key={x} className="badge badge-blue">{x}</span>)}</div></div>
              <div><p style={{ fontWeight: 800 }}>Batches</p>{mine.length ? <ul>{mine.map((b) => <li key={b.id}>{b.name}</li>)}</ul> : <p className="field-error">None yet: they see no students or content.</p>}</div>
              <div><p style={{ fontWeight: 800 }}>In those batches they can</p><ul>{PERMS.map(([k, label]) => <li key={k} style={{ color: p[k] ? 'var(--green)' : 'var(--muted)' }}>{p[k] ? '✓' : '✗'} {label}</li>)}</ul></div>
              <p className="muted small">They never see payments, other batches, 1:1 consultations, the inbox, settings or this page.</p>
            </div>
          );
        })() : null}
      </Modal>
      <Modal open={!!pwFor} title={`New password for ${pwFor?.full_name || ''}`} onClose={() => setPwFor(null)}>
        <Field label="New password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters. Share it with them privately." />
        <Button onClick={setPassword} style={{ alignSelf: 'flex-start' }}>Save password</Button>
      </Modal>
    </>
  );
}
