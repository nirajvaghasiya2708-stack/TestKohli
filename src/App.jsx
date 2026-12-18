import React, { useEffect } from 'react';
import { RouterProvider, match, navigate, useLocation } from './lib/router.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { isConfigured } from './lib/supabase.js';
import Home from './pages/Home.jsx';
import Login from './pages/auth/Login.jsx';
import Signup from './pages/auth/Signup.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';
import Enroll from './pages/Enroll.jsx';
import EnrollSuccess from './pages/EnrollSuccess.jsx';
import Consultation from './pages/Consultation.jsx';
import Booking from './pages/Booking.jsx';
import Portal from './pages/portal/Portal.jsx';
import ProtoShell from './pages/proto/ProtoShell.jsx';
import { PkCardPage, PkLink, S } from './pages/proto/pk.jsx';

const TITLES = {
  '/': 'French with Kohli | TEF-TCF Canada in 8 months', '/login': 'Log in · French with Kohli', '/signup': 'Create account · French with Kohli',
  '/enroll': 'Enrol · French with Kohli', '/consultation': 'Book a 1:1 consultation · French with Kohli',
};

function NotFound() {
  return <PkCardPage title="Page not found" intro="This page doesn't exist."><p style={S.small}><PkLink to="/">Go to the homepage</PkLink></p></PkCardPage>;
}

function Routes() {
  const { path, hash } = useLocation();
  useEffect(() => { document.title = TITLES[path] || (path.startsWith('/portal') ? 'My portal · French with Kohli' : 'French with Kohli'); }, [path]);
  useEffect(() => { if (hash && path === '/') setTimeout(() => { const el = document.getElementById(hash.slice(1)); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80 }); }, 80); }, [path, hash]);
  let m;
  if ((m = match('/portal/*', path)) || path === '/portal') return <Portal tab={(m && m['*']) || ''} />;
  if (path === '/') return <Home />; // the homepage has its own menu bar and footer
  let page;
  if (path === '/login') page = <Login />;
  else if (path === '/signup') page = <Signup />;
  else if (path === '/forgot-password') page = <ForgotPassword />;
  else if (path === '/reset-password') page = <ResetPassword />;
  else if (path === '/enroll') page = <Enroll />;
  else if (path === '/enroll/success') page = <EnrollSuccess />;
  else if (path === '/consultation') page = <Consultation />;
  else if ((m = match('/booking/:token', path))) page = <Booking token={m.token} />;
  else page = <NotFound />;
  return <ProtoShell>{page}</ProtoShell>; // same page frame as the approved prototype
}

export default function App() {
  useEffect(() => { if (window.location.pathname.endsWith('/index.html')) navigate('/', { replace: true }); }, []);
  return (
    <RouterProvider>
      <AuthProvider>
        {!isConfigured ? <div className="notice-bar"><div className="wrap">Setup needed: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the .env file (see README).</div></div> : null}
        <Routes />
      </AuthProvider>
    </RouterProvider>
  );
}
