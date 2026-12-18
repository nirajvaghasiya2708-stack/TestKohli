import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

const DEFAULTS = {
  price_p1_cents: 89900, price_p2_cents: 45000, price_p3_cents: 4500, price_consult_cents: 2000,
  consult_notice_hours: 2, consult_length_min: 20, school_timezone: 'America/Toronto',
  contact_whatsapp: '', contact_email: '', consult_zoom_link: '',
};
let cache = null;
let pending = null;

export async function loadSettings(force = false) {
  if (cache && !force) return cache;
  if (!pending || force) {
    pending = supabase.from('settings').select('key,value').then(({ data }) => {
      const out = { ...DEFAULTS };
      (data || []).forEach((r) => { out[r.key] = r.value; });
      cache = out; pending = null;
      return out;
    });
  }
  return pending;
}
export function clearSettingsCache() { cache = null; }

export function useSettings() {
  const [s, setS] = useState(cache || DEFAULTS);
  useEffect(() => { let alive = true; loadSettings().then((x) => alive && setS(x)); return () => { alive = false; }; }, []);
  return s;
}
