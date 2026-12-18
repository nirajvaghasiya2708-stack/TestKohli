import React, { useEffect } from 'react';
import { Link, navigate } from '../../lib/router.jsx';
import { useAuth } from '../../lib/auth.jsx';
import Logo from '../../components/Logo.jsx';
import { Button, Loading } from '../../components/ui.jsx';
import StudentOverview from './StudentOverview.jsx';
import StudentTasks from './StudentTasks.jsx';
import StudentLibrary from './StudentLibrary.jsx';
import Account from './Account.jsx';
import StaffBatches from './StaffBatches.jsx';
import StaffTasks from './StaffTasks.jsx';
import StaffLibrary from './StaffLibrary.jsx';
import AdminOverview from './AdminOverview.jsx';
import AdminStudents from './AdminStudents.jsx';
import AdminConsult from './AdminConsult.jsx';
import AdminTeam from './AdminTeam.jsx';
import AdminInbox from './AdminInbox.jsx';
import AdminSettings from './AdminSettings.jsx';

const TABS = {
  student: [['', 'Overview', StudentOverview], ['tasks', 'Daily tasks', StudentTasks], ['library', 'Course library', StudentLibrary], ['account', 'My account', Account]],
  tutor: [['', 'My batches', StaffBatches], ['tasks', 'Daily tasks', StaffTasks], ['library', 'Course library', StaffLibrary], ['account', 'My account', Account]],
  admin: [['', 'Overview', AdminOverview], ['students', 'Students', AdminStudents], ['batches', 'Batches & tutors', StaffBatches], ['tasks', 'Daily tasks', StaffTasks],
    ['library', 'Course library', StaffLibrary], ['consultations', '1:1 consultations', AdminConsult], ['team', 'Team & access', AdminTeam],
    ['inbox', 'Inbox', AdminInbox], ['settings', 'Settings', AdminSettings], ['account', 'My account', Account]],
};

export default function Portal({ tab }) {
  const { ready, user, profile, signOut, role } = useAuth();
  useEffect(() => {
    if (ready && !user) navigate(`/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
  }, [ready, user]);
  if (!ready || !user) return <main className="page"><div className="wrap"><Loading /></div></main>;
  if (!profile) {
    return <main className="page"><div className="wrap narrow"><div className="auth-card"><h1>Almost there</h1><p>We couldn't load your profile. Please refresh the page or log in again.</p><Button variant="dark" onClick={signOut}>Log out</Button></div></div></main>;
  }
  if (profile.suspended) {
    return <main className="page"><div className="wrap narrow"><div className="auth-card"><h1>Account suspended</h1><p>Your account is paused right now. Please contact French with Kohli on WhatsApp or by email to sort it out.</p><Button variant="dark" onClick={signOut}>Log out</Button></div></div></main>;
  }
  const tabs = TABS[role] || TABS.student;
  const current = tabs.find(([k]) => k === tab) || tabs[0];
  const Page = current[2];
  return (
    <div className="portal">
      <header className="portal-top">
        <div className="wrap header-row">
          <Logo to="/" />
          <div className="portal-user">
            <div className="who"><b>{profile.full_name || profile.email}</b><span>{role === 'admin' ? 'Main admin' : role === 'tutor' ? 'Tutor' : 'Student'}</span></div>
            <Button variant="white" size="sm" onClick={async () => { await signOut(); navigate('/'); }}>Log out</Button>
          </div>
        </div>
      </header>
      <nav className="portal-tabs" aria-label="Portal">
        <div className="wrap tabs-row">
          {tabs.map(([k, label]) => (
            <Link key={k || 'home'} to={`/portal${k ? '/' + k : ''}`} className="tab" aria-current={current[0] === k ? 'page' : undefined}>{label}</Link>
          ))}
        </div>
      </nav>
      <main className="portal-main"><div className="wrap"><Page /></div></main>
    </div>
  );
}
