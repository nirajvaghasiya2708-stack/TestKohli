// After Stripe: the prototype's "Payment confirmed. Welcome!" screen, shown once Stripe has confirmed the payment.
import React, { useEffect, useState } from 'react';
import { navigate, useQueryParam } from '../lib/router.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { addMinutes, fmtClock, money } from '../lib/format.js';
import { CheckoutFrame, InfoTile, Loading, SuccessCard, cta, redBtn, successH1, successP, warnBox } from './proto/checkout.jsx';

const TITLE = { p1: 'Phase 1 · Full grammar course, Basic to Advanced (4 months)', p2: 'Phase 2 · Non-exam-specific practice with a native speaker (1.5 months)' };
const NEXT1 = { p1: 'Module A1 and your first lesson PDF are already open in your student portal.', p2: 'Week 1 is already unlocked in your student portal.' };

export default function EnrollSuccess() {
  const id = useQueryParam('enrollment');
  const { user, profile, ready } = useAuth();
  const [row, setRow] = useState(null);
  const [batch, setBatch] = useState(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!ready || !user || !id) return undefined;
    let alive = true;
    const check = async () => {
      const { data } = await supabase.from('enrollments').select('*').eq('id', id).maybeSingle();
      if (!alive) return;
      setRow(data);
      if (data?.batch_id && !batch) { const { data: b } = await supabase.from('batches').select('name,start_time,duration_min').eq('id', data.batch_id).maybeSingle(); if (alive) setBatch(b); }
      if (data?.status !== 'paid') setTimeout(() => alive && setTries((t) => t + 1), 2500);
    };
    if (tries < 24) check();
    return () => { alive = false; };
  }, [ready, user, id, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = ['Account', 'Class time', 'Payment', 'Portal'];
  if (row?.status === 'paid') {
    const first = (profile?.full_name || '').trim().split(' ')[0] || 'Student';
    return (
      <SuccessCard>
        <h1 style={successH1}>Payment confirmed. Welcome, {first}!</h1>
        <p style={successP}>You're enrolled in <b>{TITLE[row.plan] || row.plan}</b>. Stripe has emailed your receipt to <b>{profile?.email || user.email}</b>.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <InfoTile k="AMOUNT PAID" v={money(row.amount_cents)} color="#2B4C8C" />
          <InfoTile k="PAID WITH" v="Card · Stripe" />
          <InfoTile k="CLASS TIME" v={batch ? `${batch.name} · ${fmtClock(batch.start_time)} – ${fmtClock(addMinutes(batch.start_time, batch.duration_min))} ET` : '—'} size="17px" />
          <InfoTile k="PAYMENT ID" v={String(row.id).slice(0, 8).toUpperCase()} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ fontWeight: '800' }}>What happens next</p>
          <p style={{ color: '#415276' }}><span style={{ color: '#2B4C8C', fontWeight: '800' }}>1</span>&nbsp; {NEXT1[row.plan] || NEXT1.p1}</p>
          <p style={{ color: '#415276' }}><span style={{ color: '#2B4C8C', fontWeight: '800' }}>2</span>&nbsp; Our team will contact you on WhatsApp ({profile?.whatsapp || profile?.phone || 'your number'}) with your batch details.</p>
          <p style={{ color: '#415276' }}><span style={{ color: '#2B4C8C', fontWeight: '800' }}>3</span>&nbsp; Join your live classes on Zoom from the portal.</p>
        </div>
        <button type="button" onClick={() => navigate('/portal')} style={redBtn}>Go to my student portal</button>
      </SuccessCard>
    );
  }
  return (
    <CheckoutFrame steps={steps} cur={2} title={tries >= 24 ? 'Payment received?' : 'Confirming your payment…'} intro={tries >= 24 ? "We haven't received the confirmation from Stripe yet. This can take a minute." : 'This usually takes a few seconds.'}>
      {tries >= 24 ? <><p style={warnBox}>Refresh this page, or open your portal in a moment.</p><button type="button" onClick={() => navigate('/portal')} style={cta}>Open my portal</button></> : <Loading />}
    </CheckoutFrame>
  );
}
