// Page frame from the approved prototype (Portal.dc.html): header with logo, sign-in note, login/logout and "Back to website".
// Every portal, login and checkout screen is wrapped in it, so they look exactly like the prototype.
import React from 'react';
import { navigate, useLocation } from '../../lib/router.jsx';
import { useAuth } from '../../lib/auth.jsx';
import './portal.css';

const spa = (to) => (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); navigate(to); };

export function headerNoteFor(profile, path) {
  if (profile) {
    const first = (profile.full_name || '').trim().split(' ')[0] || profile.email;
    if (profile.role === 'admin') return `Signed in as ${profile.full_name || profile.email} (admin)`;
    if (profile.role === 'tutor') return `Signed in as ${profile.full_name || profile.email} (tutor)`;
    return `Signed in as ${first}`;
  }
  return /^\/(enroll|consultation|booking)/.test(path) ? 'Secure checkout' : '';
}

export default function ProtoShell({ children }) {
  const { user, profile, signOut } = useAuth();
  const { path } = useLocation();
  const onLogin = path === '/login';
  const note = headerNoteFor(user ? profile : null, path);
  const logout = async () => { await signOut(); navigate('/login'); };
  return (
    <div className="pk-proto" style={{ fontFamily: 'Manrope, sans-serif', background: '#F4F7FC', color: '#0E2350', fontSize: '16px', lineHeight: '1.55', minHeight: '100vh', minWidth: '0' }}>

<header style={{borderBottom: "1px solid #E2E6EE", background: "#F4F7FC"}}>
<div className={"pk-headin"} style={{maxWidth: "1240px", margin: "0 auto", padding: "16px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "14px"}}>
<a href={"/"} onClick={spa("/")} style={{minHeight: "44px", textDecoration: "none", display: "flex", alignItems: "center", gap: "10px"}}>
<span aria-hidden={"true"} style={{width: "42px", height: "42px", borderRadius: "50%", background: "#0e2350", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 2px #ffffff, 0 0 0 4px #C92636"}}><svg width={"20"} height={"24"} viewBox={"0 0 26 30"} fill={"#ffffff"}><path d={"M12 1h2v4h-2zM11 5h4l1 8h-6zM8.5 13h9v1.6h-9zM9.5 14.6h7l2 7h-11zM7 21.6h12v1.6H7zM8 23.2h10l3 6.3h-4.2q-1.2-3.4-3.8-3.4t-3.8 3.4H5z"} /></svg></span>
<span style={{fontWeight: "800", fontSize: "21px"}}>French with <span style={{color: "#C92636"}}>Kohli</span></span>
</a>
<div className={"pk-headbtns"} style={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", fontSize: "14px", fontWeight: "700"}}>
<span className={"pk-note"} style={{color: "#5C677E"}}>{note}</span>
{(!user && !onLogin) ? <><button type={"button"} onClick={() => navigate("/login")} style={{cursor: "pointer", background: "transparent", color: "#0E2350", border: "1px solid #C3CAD8", padding: "9px 14px", borderRadius: "10px", fontWeight: "700"}}>Student login</button></> : null}
{!!user && path !== "/portal/account" ? <><button type={"button"} className={"pk-acct"} onClick={() => navigate("/portal/account")} style={{cursor: "pointer", background: "transparent", color: "#0E2350", border: "1px solid #C3CAD8", padding: "9px 14px", borderRadius: "10px", fontWeight: "700"}}>My account</button></> : null}
{!!user ? <><button type={"button"} onClick={logout} style={{cursor: "pointer", background: "transparent", color: "#0E2350", border: "1px solid #C3CAD8", padding: "9px 14px", borderRadius: "10px", fontWeight: "700"}}>Log out</button></> : null}
<a href={"/"} onClick={spa("/")} style={{textDecoration: "none", color: "#0E2350", border: "1px solid #D4D9E4", padding: "9px 14px", borderRadius: "10px"}}>← <span className={"pk-backtxt"}>Back to website</span><span className={"pk-backshort"} style={{display: "none"}}>Website</span></a>
</div>
</div>
</header>

      {children}
    </div>
  );
}
