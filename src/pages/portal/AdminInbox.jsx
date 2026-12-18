import React, { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useLoad, must } from '../../lib/useLoad.js';
import { waLink } from '../../lib/format.js';
import { Alert, Badge, Button, ConfirmButton, Empty, Flash, Field, Loading, Pager, useFlash } from '../../components/ui.jsx';
import { PageHead } from './shared.jsx';

const KINDS = { contact: ['Contact form', 'blue'], phase3: ['Phase 3 request', 'red'], batch_change: ['Batch change', 'amber'] };

export default function AdminInbox() {
  const [filter, setFilter] = useState('new');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const PAGE = 15;
  const [msg, flash] = useFlash();
  const d = useLoad(async () => must(await supabase.from('inquiries').select('*').order('created_at', { ascending: false }).limit(1000)) || [], []);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const s = q.trim().toLowerCase();
  const list = d.data.filter((x) => (filter === 'new' ? !x.handled : filter === 'all' ? true : x.kind === filter)
    && (!s || [x.full_name, x.email, x.whatsapp, x.interest, x.message].some((v) => String(v || '').toLowerCase().includes(s))));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages);
  const mark = async (x, v) => { const { error } = await supabase.from('inquiries').update({ handled: v }).eq('id', x.id); if (error) flash('error', error.message); else d.reload(); };
  const del = async (x) => { const { error } = await supabase.from('inquiries').delete().eq('id', x.id); if (error) flash('error', error.message); else d.reload(); };
  const tabs = [['new', `New (${d.data.filter((x) => !x.handled).length})`], ['all', 'All'], ['contact', 'Contact form'], ['phase3', 'Phase 3 requests'], ['batch_change', 'Batch changes']];
  return (
    <>
      <PageHead title="Inbox" sub="Contact-form messages, Phase 3 requests and batch-change requests from students." />
      <div className="row">{tabs.map(([k, l]) => <Button key={k} size="sm" variant={filter === k ? 'dark' : 'outline'} aria-pressed={filter === k ? 'true' : 'false'} onClick={() => { setFilter(k); setPage(1); }}>{l}</Button>)}</div>
      <Field label="Search messages" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <Flash msg={msg} />
      <Pager page={cur} total={list.length} size={PAGE} onPage={setPage} label="messages" />
      {!list.length ? <Empty title="Nothing here">New messages show up here.</Empty> : list.slice((cur - 1) * PAGE, cur * PAGE).map((x) => (
        <div key={x.id} className="item">
          <div className="item-top">
            <div style={{ minWidth: 0 }}><p className="item-title">{x.full_name || '(no name)'} <Badge tone={KINDS[x.kind][1]}>{KINDS[x.kind][0]}</Badge> {x.handled ? <Badge tone="green">Done</Badge> : null}</p>
              <p className="item-sub">{x.email}{x.whatsapp ? ` · ${x.whatsapp}` : ''} · {new Date(x.created_at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
          </div>
          {x.interest ? <p style={{ fontWeight: 700 }}>{x.interest}</p> : null}
          {x.message ? <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.message}</p> : null}
          <div className="row">
            {x.whatsapp ? <a className="btn btn-outline btn-sm" href={waLink(x.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
            {x.email ? <a className="btn btn-outline btn-sm" href={`mailto:${x.email}`}>Email</a> : null}
            <Button variant={x.handled ? 'ghost' : 'dark'} size="sm" onClick={() => mark(x, !x.handled)}>{x.handled ? 'Mark as new' : 'Mark as done'}</Button>
            <ConfirmButton confirmText="Delete" onConfirm={() => del(x)}>Delete</ConfirmButton>
          </div>
        </div>
      ))}
      {list.length > PAGE ? <Pager page={cur} total={list.length} size={PAGE} onPage={setPage} label="messages" /> : null}
    </>
  );
}
