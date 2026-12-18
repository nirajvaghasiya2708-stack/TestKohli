// Create-account page in the prototype's design (same form as the checkout's account step).
import React, { useEffect } from 'react';
import { navigate, useQueryParam } from '../../lib/router.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { useSettings } from '../../lib/settings.js';
import { safeNext } from './Login.jsx';
import { AccountForm } from '../Enroll.jsx';
import { CheckoutFrame } from '../proto/checkout.jsx';

export default function Signup() {
  const next = safeNext(useQueryParam('next'));
  const { user, ready } = useAuth();
  const s = useSettings();
  useEffect(() => { if (ready && user) navigate(next, { replace: true }); }, [ready, user, next]);
  return (
    <CheckoutFrame steps={['Account', 'Portal']} cur={0} title="Create your student account" intro="You'll use this account to enrol, join your Zoom classes and open your course material.">
        <AccountForm plan={null} settings={s} next={next} cta="Create my account" onDone={() => navigate(next)} />
    </CheckoutFrame>
  );
}
