import React, { useEffect, useState } from 'react';
import { Link, useQueryParam } from '../lib/router.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { PLAN_INFO } from '../lib/format.js';
import { Loading, Steps } from '../components/ui.jsx';

export default function EnrollSuccess() {
  const id = useQueryParam('enrollment');
  const { user, ready } = useAuth();
  const [row, setRow] = useState(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!ready || !user || !id) return undefined;
    let alive = true;
    const check = async () => {
      const { data } = await supabase.from('enrollments').select('*').eq('id', id).maybeSingle();
      if (!alive) return;
      setRow(data);
      if (data?.status !== 'paid') setTimeout(() => alive && setTries((t) => t + 1), 2500);
    };
    if (tries < 24) check();
    return () => { alive = false; };
  }, [ready, user, id, tries]);
  const paid = row?.status === 'paid';
  return (
    <main className="page"><div className="wrap narrow"><div className="auth-card">
      <Steps steps={['Account', 'Batch', 'Payment', 'Done']} current={paid ? 3 : 2} />
      {paid ? (
        <>
          <h1>You're enrolled! 🎉</h1>
          <p>Thank you for joining <b>{PLAN_INFO[row.plan]?.name}</b>. Your Zoom class link, lesson PDFs and daily tasks are waiting in your student portal.</p>
          <Link to="/portal" className="btn btn-primary btn-lg">Go to my portal</Link>
        </>
      ) : tries >= 24 ? (
        <>
          <h1>Payment received?</h1>
          <p>We haven't received the confirmation from Stripe yet. This can take a minute. Refresh this page, or open your portal in a moment.</p>
          <Link to="/portal" className="btn btn-dark">Open my portal</Link>
        </>
      ) : (
        <><h1>Confirming your payment…</h1><Loading label="This usually takes a few seconds." /></>
      )}
    </div></div></main>
  );
}
