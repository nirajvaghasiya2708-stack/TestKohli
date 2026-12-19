import React, { useEffect } from 'react';
import { navigate } from '../../lib/router.jsx';
import { useAuth } from '../../lib/auth.jsx';
import ProtoShell from '../proto/ProtoShell.jsx';
import StudentHome from './StudentHome.jsx';
import Account from './Account.jsx';
import StaffBatches from './StaffBatches.jsx';
import StaffTasks from './StaffTasks.jsx';
import StaffLibrary from './StaffLibrary.jsx';
import StaffZoom from './StaffZoom.jsx';
import StaffHomework from './StaffHomework.jsx';
import { batchLabel, useBatchChoice, useStaffBatches } from './shared.jsx';
import AdminOverview from './AdminOverview.jsx';
import AdminStudents from './AdminStudents.jsx';
import AdminConsult from './AdminConsult.jsx';
import AdminTeam from './AdminTeam.jsx';
import AdminInbox from './AdminInbox.jsx';
import AdminSettings from './AdminSettings.jsx';

// Tabs use the prototype's labels and order; Overview, Students, Inbox and Settings are extra screens the live site needs.
const TABS = {
  student: [['', 'My course', StudentHome], ['tasks', 'Daily tasks', StudentHome], ['library', 'Course library', StudentHome], ['account', 'My account', Account]],
  tutor: [['library', 'Course library (A1–B2)', StaffLibrary, 'lib'], ['tasks', 'Daily tasks', StaffTasks, 'tasks'], ['homework', 'Homework', StaffHomework, 'hw'], ['zoom', 'Zoom class', StaffZoom, 'zoom'], ['', 'My batch', StaffBatches], ['account', 'My account', Account]],
  admin: [['', 'Overview', AdminOverview], ['library', 'Course library (A1–B2)', StaffLibrary], ['tasks', 'Daily tasks', StaffTasks], ['homework', 'Homework', StaffHomework], ['zoom', 'Zoom class', StaffZoom], ['batches', 'Batches & seats', StaffBatches],
    ['consultations', '1:1 consultations', AdminConsult], ['team', 'Team & access', AdminTeam], ['students', 'Students', AdminStudents],
    ['inbox', 'Inbox', AdminInbox], ['settings', 'Settings', AdminSettings], ['account', 'My account', Account]],
};

const card = { maxWidth: '480px', margin: '0 auto', padding: '64px 24px 96px', display: 'flex', flexDirection: 'column', gap: '20px' };
function Notice({ title, text, onLogout }) {
  return (
    <main style={card}>
      <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '22px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h1 style={{ fontSize: '28px' }}>{title}</h1><p style={{ color: '#415276' }}>{text}</p>
        {onLogout ? <button type="button" onClick={onLogout} style={{ cursor: 'pointer', border: '0', background: '#0E2350', color: '#FFFFFF', fontWeight: '800', fontSize: '16px', padding: '14px', borderRadius: '12px' }}>Log out</button> : null}
      </div>
    </main>
  );
}

const BATCH_TABS = new Set(['library', 'tasks', 'homework', 'zoom', 'batches']);
/** The prototype's BATCH menu at the top of the admin portal: picks the batch every batch screen works on. */
function HeaderBatch() {
  const list = useStaffBatches();
  const [batch, choose] = useBatchChoice(list.data);
  if (!list.data?.length) return null;
  return (
    <div className="pk-admsel" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: '800', color: '#5C677E' }}>BATCH
        <select value={batch?.id || ''} onChange={(e) => choose(e.target.value)} aria-label="Batch you are managing" style={{ fontSize: '15px', fontWeight: '700', padding: '10px 12px', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', color: '#0E2350', maxWidth: '100%', fontFamily: 'inherit' }}>
          {list.data.map((b) => <option key={b.id} value={b.id}>{batchLabel(b)}{b.active ? '' : ' (closed)'}</option>)}
        </select>
      </label>
    </div>
  );
}

export default function Portal({ tab }) {
  const { ready, user, profile, signOut, role, staff } = useAuth();
  useEffect(() => {
    if (ready && !user) navigate(`/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
  }, [ready, user]);
  let body;
  if (!ready || !user) body = <main style={card}><p role="status" style={{ color: '#415276', fontWeight: 700, textAlign: 'center' }}>Loading…</p></main>;
  else if (!profile) body = <Notice title="Almost there" text="We couldn't load your profile. Please refresh the page or log in again." onLogout={signOut} />;
  else if (profile.suspended) body = <Notice title="Account suspended" text="Your account is paused right now. Please contact French with Kohli on WhatsApp or by email to sort it out." onLogout={signOut} />;
  else {
    const PERM = { lib: ['library', 'upload'], tasks: ['tasks'], hw: ['library', 'tasks'], zoom: ['zoom'] };
    const tabs = (TABS[role] || TABS.student).filter((t) => !t[3] || PERM[t[3]].some((k) => staff?.perms?.[k]));
    const current = tabs.find(([k]) => k === tab) || tabs[0];
    const Page = current[2];
    if (role !== 'admin' && role !== 'tutor') body = current[0] === 'account' ? <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '36px 24px 80px', display: 'flex', flexDirection: 'column', gap: '24px' }}><Account /></main> : <StudentHome tab={current[0]} />;
    else {
      const isMain = role === 'admin';
      const mine = (staff?.batchNames || []).join(', ');
      body = (
        <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '36px 24px 80px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
            <div style={{ flex: '1 1 300px', minWidth: '0' }}>
              <p style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.08em' }}>ADMIN PORTAL · {isMain ? 'Main admin' : 'Tutor'}: {profile.full_name || profile.email}</p>
              <h1 style={{ fontSize: 'clamp(26px, 4vw, 34px)' }}>{current[1]}</h1>
              <p style={{ color: '#5C677E', fontSize: '14px', marginTop: '2px' }}>{isMain ? 'You can manage everything, including batches, consultations and your team.' : `You can only see and change what the main admin has given you access to, for your batch${mine ? ': ' + mine : ''}.`}</p>
            </div>
            {(BATCH_TABS.has(current[0]) || (!isMain && current[0] === '')) ? <HeaderBatch /> : null}
          </div>
          <div role="tablist" aria-label="Portal" className="pk-admtabs" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #D4D9E4', paddingBottom: '12px' }}>
            {tabs.map(([k, label]) => {
              const on = current[0] === k; const to = `/portal${k ? '/' + k : ''}`;
              return <a key={k || 'home'} href={to} role="tab" aria-selected={on ? 'true' : 'false'} aria-current={on ? 'page' : undefined} onClick={(e) => { e.preventDefault(); navigate(to); }}
                style={{ cursor: 'pointer', background: on ? '#0E2350' : '#FFFFFF', border: `1px solid ${on ? '#0E2350' : '#D4D9E4'}`, color: on ? '#F4F7FC' : '#0E2350', fontWeight: '800', padding: '10px 16px', borderRadius: '12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>{label}</a>;
            })}
          </div>
          <div className="pk-admbody" style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}><Page /></div>
        </main>
      );
    }
  }
  return <ProtoShell>{body}</ProtoShell>;
}
