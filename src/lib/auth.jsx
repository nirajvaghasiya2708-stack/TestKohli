// Who is logged in, their profile (role), and for tutors: their batches and permissions.
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [profile, setProfile] = useState(null);
  const [staff, setStaff] = useState({ batchIds: [], perms: null });
  const [recovery, setRecovery] = useState(false);

  const loadProfile = useCallback(async (s) => {
    if (!s?.user) { setProfile(null); setStaff({ batchIds: [], perms: null }); return; }
    const { data: p } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    setProfile(p || null);
    if (p?.role === 'tutor') {
      const [{ data: bt }, { data: perms }] = await Promise.all([
        supabase.from('batch_tutors').select('batch_id').eq('tutor_id', p.id),
        supabase.from('tutor_permissions').select('*').eq('tutor_id', p.id).maybeSingle(),
      ]);
      const ids = (bt || []).map((x) => x.batch_id);
      const { data: bn } = ids.length ? await supabase.from('batches').select('id,name').in('id', ids) : { data: [] };
      setStaff({ batchIds: ids, batchNames: (bn || []).map((x) => x.name), perms: perms || { library: false, upload: false, zoom: false, roster: false, tasks: false } });
    } else {
      setStaff({ batchIds: [], perms: null });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      await loadProfile(data.session);
      setSession(data.session || null);
    });
    const { data } = supabase.auth.onAuthStateChange(async (event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'TOKEN_REFRESHED') { setSession(s); return; }
      await loadProfile(s);
      setSession(s || null);
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [loadProfile]);

  const value = {
    session, user: session?.user || null, profile, staff, recovery,
    ready: session !== undefined,
    role: profile?.role || null,
    isAdmin: profile?.role === 'admin',
    isTutor: profile?.role === 'tutor',
    isStaff: profile?.role === 'admin' || profile?.role === 'tutor',
    /** Can the current staff member do `perm` (library, upload, zoom, roster, tasks) for this batch? */
    can(perm, batchId) {
      if (profile?.role === 'admin') return true;
      if (profile?.role !== 'tutor' || !staff.perms?.[perm]) return false;
      return batchId ? staff.batchIds.includes(batchId) : true;
    },
    refresh: () => loadProfile(session),
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
