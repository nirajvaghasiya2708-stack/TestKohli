// Menu bar for every page except the homepage (which has the identical bar built in).
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from '../lib/router.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { LogoMark } from './Logo.jsx';

const MENU = [
  ['Home', '/#top', 'M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  ['Courses', '/#programs', 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z'],
  ['8-month timeline', '/#timeline', 'M12 8v4l3 3M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
  ['Why Kohli?', '/#why', 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z'],
  ['Our guarantee', '/#guarantee', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  ['Results', '/#results', 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.21 13.89 7 23l5-3 5 3-1.21-9.12'],
  ['Free lessons', '/#free', 'M23 7l-7 5 7 5V7zM1 5h15v14H1z'],
  ['FAQ', '/#faq', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
  ['Contact us', '/#contact', 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6'],
];

export default function SiteHeader() {
  const { user } = useAuth();
  const s = useSettings();
  const { path } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, []);
  const price = '$' + Math.round(Number(s.price_consult_cents) / 100);
  const login = user ? ['/portal', 'My portal'] : ['/login', 'Student login'];
  return (
    <>
      <nav className="sh-bar">
        <div className="sh-in">
          <Link to="/" className="sh-logo" aria-label="French with Kohli, home"><LogoMark /><span className="logo-text"><span className="logo-name">French with <b>Kohli</b></span><span className="logo-sub">TEF CANADA · TCF CANADA</span></span></Link>
          <div className="sh-links">
            <Link to="/#top" className="sh-link">Home</Link>
            <Link to="/#programs" className="sh-link">Courses</Link>
            <Link to={login[0]} className="sh-link">{login[1]}</Link>
          </div>
          <div className="sh-right">
            <Link to="/consultation" className="sh-book"><span className="sh-dot" aria-hidden="true" />Book 1:1 consultation ({price})</Link>
            <button type="button" className="sh-burger" aria-label="Open menu" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(true)}><span /><span /><span /></button>
          </div>
        </div>
      </nav>
      <div className="sh-overlay" aria-hidden="true" onClick={() => setOpen(false)} style={{ opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' }} />
      <aside className="sh-drawer" aria-label="Site menu" aria-hidden={open ? 'false' : 'true'} style={{ transform: `translateX(${open ? '0' : '105%'})`, visibility: open ? 'visible' : 'hidden' }}>
        <div className="sh-dhead"><p>French with <b>Kohli</b></p><button type="button" className="icon-btn" aria-label="Close menu" onClick={() => setOpen(false)}>×</button></div>
        <nav className="sh-dnav">
          {MENU.map(([l, h, icon]) => (
            <Link key={l} to={h} className="sh-mi" onClick={() => setOpen(false)}>
              <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg></span>{l}
            </Link>
          ))}
        </nav>
        <div className="sh-dfoot">
          <Link to={login[0]} className="btn btn-outline">{user ? 'Open my portal' : 'Student portal login'}</Link>
          <Link to="/consultation" className="btn btn-primary">Book 1:1 consultation ({price})</Link>
        </div>
      </aside>
    </>
  );
}
