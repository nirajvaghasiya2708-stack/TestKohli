import React from 'react';
import { Link } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useLoad, must } from '../../lib/useLoad.js';
import { PLAN_INFO, addMinutes, fmtClock, momentLabel, money, todayIso } from '../../lib/format.js';
import { Alert, Badge, Card, Empty, Loading, Stat } from '../../components/ui.jsx';
import { PageHead } from './shared.jsx';

export default function AdminOverview() {
  const d = useLoad(async () => {
    const monthStart = todayIso().slice(0, 8) + '01';
    const [enr, seats, bookings, inbox, people] = await Promise.all([
      supabase.from('enrollments').select('*').order('created_at', { ascending: false }).then(must),
      supabase.rpc('public_batches').then(must),
      supabase.from('consult_bookings').select('*').in('status', ['paid', 'pending']).gte('starts_at', new Date(Date.now() - 3600e3).toISOString()).order('starts_at').limit(6).then(must),
      supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('handled', false),
      supabase.from('profiles').select('id,full_name,email,role,created_at').then(must),
    ]);
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [recentBookings, recentInbox, recentTasks] = await Promise.all([
      supabase.from('consult_bookings').select('id,full_name,status,created_at,paid_at,starts_at').gte('created_at', since).order('created_at', { ascending: false }).limit(15).then(must),
      supabase.from('inquiries').select('id,full_name,kind,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(15).then(must),
      supabase.from('daily_tasks').select('id,title,created_by,created_at,batch_id').gte('created_at', since).order('created_at', { ascending: false }).limit(15).then(must),
    ]);
    const pp = Object.fromEntries((people || []).map((p) => [p.id, p]));
    const who = (id) => pp[id]?.full_name || pp[id]?.email || 'Someone';
    const feed = [
      ...(people || []).filter((p) => p.created_at >= since && p.role === 'student').map((p) => ({ at: p.created_at, icon: '+', tone: 'blue', text: `${p.full_name || p.email} created an account` })),
      ...(enr || []).filter((e) => e.created_at >= since || (e.paid_at || '') >= since).map((e) => (e.status === 'paid'
        ? { at: e.paid_at || e.created_at, icon: '$', tone: 'green', text: `${who(e.student_id)} paid for ${PLAN_INFO[e.plan]?.short}` }
        : { at: e.created_at, icon: '…', tone: 'amber', text: `${who(e.student_id)} started checkout for ${PLAN_INFO[e.plan]?.short}${e.status === 'cancelled' ? ' (cancelled)' : ''}` })),
      ...(recentBookings || []).map((b) => ({ at: b.paid_at || b.created_at, icon: '1:1', tone: b.status === 'paid' || b.status === 'done' ? 'green' : 'amber', text: `${b.full_name} ${b.status === 'paid' || b.status === 'done' ? 'booked' : b.status === 'cancelled' ? 'cancelled' : 'started booking'} a consultation for ${momentLabel(b.starts_at)}` })),
      ...(recentInbox || []).map((x) => ({ at: x.created_at, icon: '✉', tone: 'blue', text: `${x.full_name || 'Someone'} sent ${x.kind === 'phase3' ? 'a Phase 3 request' : x.kind === 'batch_change' ? 'a batch-change request' : 'a message'}` })),
      ...(recentTasks || []).map((t) => ({ at: t.created_at, icon: '✓', tone: 'grey', text: `${who(t.created_by)} posted a task: ${t.title}` })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
    const paid = (enr || []).filter((e) => e.status === 'paid');
    const monthBookings = must(await supabase.from('consult_bookings').select('amount_cents,paid_at').in('status', ['paid', 'done']).gte('paid_at', monthStart));
    return {
      paid, seats: seats || [], bookings: bookings || [], newInbox: inbox.count || 0,
      people: pp, feed, accounts: (people || []).filter((p) => p.role === 'student').length,
      revenue: paid.filter((e) => (e.paid_at || '') >= monthStart).reduce((a, e) => a + e.amount_cents, 0) + (monthBookings || []).reduce((a, b) => a + b.amount_cents, 0),
      students: new Set(paid.map((e) => e.student_id)).size,
    };
  }, []);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;
  const x = d.data;
  return (
    <>
      <PageHead title="Overview" sub="How French with Kohli is doing today." />
      <div className="grid-3">
        <Stat label="Paying students" value={x.students} sub={`${x.accounts} accounts in total`} />
        <Stat label="Paid this month" value={money(x.revenue)} sub="Courses + consultations" />
        <Stat label="New messages" value={x.newInbox} sub={<Link to="/portal/inbox" className="link">Open inbox</Link>} />
      </div>
      <div className="grid-2">
        <Card title="Seats by batch" actions={<Link to="/portal/batches" className="btn btn-outline btn-sm">Manage batches</Link>}>
          {x.seats.length ? x.seats.map((b) => (
            <div key={b.id} className="stack" style={{ gap: 4 }}>
              <div className="row-between"><b>{b.name} · {fmtClock(b.start_time)}–{fmtClock(addMinutes(b.start_time, b.duration_min))}</b><Badge tone={b.seats_left ? 'green' : 'red'}>{b.seats_left ? `${b.seats_left} left` : 'Full'}</Badge></div>
              <div className="seatbar"><i style={{ width: `${Math.min(100, (b.taken / b.seats) * 100)}%` }} /></div>
            </div>
          )) : <Empty title="No open batches" />}
        </Card>
        <Card title="Next 1:1 consultations" actions={<Link to="/portal/consultations" className="btn btn-outline btn-sm">Open planner</Link>}>
          {x.bookings.length ? x.bookings.map((b) => (
            <div key={b.id} className="item"><div className="item-top"><b>{b.full_name}</b><Badge tone={b.status === 'paid' ? 'green' : 'amber'}>{b.status === 'paid' ? 'Paid' : 'Paying…'}</Badge></div><p className="item-sub">{momentLabel(b.starts_at)}</p></div>
          )) : <Empty title="No upcoming consultations" />}
        </Card>
      </div>
      <Card title="Recent activity" actions={<span className="muted small">Last 30 days</span>}>
        {x.feed.length ? x.feed.map((a, i) => (
          <div key={i} className="activity">
            <span className={`activity-dot badge-${a.tone}`} aria-hidden="true">{a.icon}</span>
            <div style={{ minWidth: 0 }}><p style={{ fontWeight: 700, color: 'var(--text)' }}>{a.text}</p><p className="muted small">{new Date(a.at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
          </div>
        )) : <Empty title="Nothing yet">Sign-ups, payments, bookings, messages and new tasks show up here.</Empty>}
      </Card>
      <Card title="Latest course payments" actions={<Link to="/portal/students" className="btn btn-outline btn-sm">All students</Link>}>
        {x.paid.slice(0, 8).map((e) => (
          <div key={e.id} className="row-between" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 8 }}>
            <span><b>{x.people[e.student_id]?.full_name || x.people[e.student_id]?.email || 'Student'}</b> · {PLAN_INFO[e.plan]?.short}</span>
            <span className="muted small">{money(e.amount_cents)} · {new Date(e.paid_at || e.created_at).toLocaleDateString('en-CA')}</span>
          </div>
        ))}
        {!x.paid.length ? <Empty title="No payments yet" /> : null}
      </Card>
    </>
  );
}
