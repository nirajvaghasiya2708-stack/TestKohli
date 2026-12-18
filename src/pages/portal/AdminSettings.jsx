import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { clearSettingsCache, loadSettings } from '../../lib/settings.js';
import { Button, Card, Field, Flash, Loading, useFlash } from '../../components/ui.jsx';
import { PageHead } from './shared.jsx';

const PRICE_KEYS = [['price_p1_cents', 'Phase 1 – Grammar'], ['price_p2_cents', 'Phase 2 – Practice'], ['price_p3_cents', 'Phase 3 – per 1:1 session'], ['price_consult_cents', '1:1 consultation']];

export default function AdminSettings() {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, flash] = useFlash();
  useEffect(() => {
    loadSettings(true).then((s) => setF({
      ...Object.fromEntries(PRICE_KEYS.map(([k]) => [k, String(Number(s[k]) / 100)])),
      consult_length_min: String(s.consult_length_min), consult_notice_hours: String(s.consult_notice_hours),
      consult_zoom_link: s.consult_zoom_link || '', contact_whatsapp: s.contact_whatsapp || '', contact_email: s.contact_email || '',
    }));
  }, []);
  if (!f) return <Loading />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    for (const [k, l] of PRICE_KEYS) if (!(Number(f[k]) > 0)) return flash('error', `Enter a price for ${l}`);
    const len = Number(f.consult_length_min), notice = Number(f.consult_notice_hours);
    if (!(len >= 5 && len <= 240)) return flash('error', 'Consultation length must be between 5 and 240 minutes');
    if (!(notice >= 0 && notice <= 168)) return flash('error', 'Minimum notice must be between 0 and 168 hours');
    if (f.consult_zoom_link && !/^https:\/\//.test(f.consult_zoom_link.trim())) return flash('error', 'The Zoom link should start with https://');
    setBusy(true);
    const rows = [
      ...PRICE_KEYS.map(([k]) => ({ key: k, value: Math.round(Number(f[k]) * 100), is_public: true })),
      { key: 'consult_length_min', value: len, is_public: true }, { key: 'consult_notice_hours', value: notice, is_public: true },
      { key: 'consult_zoom_link', value: f.consult_zoom_link.trim(), is_public: false },
      { key: 'contact_whatsapp', value: f.contact_whatsapp.trim(), is_public: true }, { key: 'contact_email', value: f.contact_email.trim(), is_public: true },
    ];
    const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'key' });
    setBusy(false);
    if (error) return flash('error', error.message);
    clearSettingsCache(); flash('success', 'Settings saved. Prices on the website and at checkout use them now.');
  };
  return (
    <>
      <PageHead title="Settings" sub="Prices, consultation rules and contact details shown on the website." />
      <Flash msg={msg} />
      <div className="grid-2">
        <Card title="Prices (CAD)">
          {PRICE_KEYS.map(([k, l]) => <Field key={k} label={l} type="number" min="1" step="1" value={f[k]} onChange={set(k)} />)}
          <p className="muted small">Stripe charges these amounts. Changing a price doesn't change what students already paid.</p>
        </Card>
        <Card title="1:1 consultations">
          <Field label="Length of each slot (minutes)" type="number" min="5" max="240" value={f.consult_length_min} onChange={set('consult_length_min')} />
          <Field label="Minimum notice (hours)" type="number" min="0" max="168" value={f.consult_notice_hours} onChange={set('consult_notice_hours')} hint="Students can't book a time sooner than this." />
          <Field label="Your Zoom link for consultations" type="url" value={f.consult_zoom_link} onChange={set('consult_zoom_link')} placeholder="https://us02web.zoom.us/j/…" hint="Only shown to people who paid, on their booking page." />
        </Card>
        <Card title="Contact details on the homepage">
          <Field label="WhatsApp number" type="tel" value={f.contact_whatsapp} onChange={set('contact_whatsapp')} placeholder="+1 416 555 0100" />
          <Field label="Email" type="email" value={f.contact_email} onChange={set('contact_email')} placeholder="hello@frenchwithkohli.com" />
        </Card>
      </div>
      <Button size="lg" busy={busy} onClick={save} style={{ alignSelf: 'flex-start' }}>Save settings</Button>
    </>
  );
}
