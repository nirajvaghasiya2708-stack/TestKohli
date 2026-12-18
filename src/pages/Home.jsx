// Homepage. Markup, styles and animations are carried over 1:1 from the approved prototype;
// links, prices and the contact form are connected to the real site (router, Settings, database).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { navigate } from '../lib/router.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { digits, isEmail, money, waLink } from '../lib/format.js';
import './home.css';

/* eslint-disable */
const T = {"name": "Navy & Red (TEF Exam style)", "bg": "#F4F7FC", "ink": "#0E2350", "dark": "#0E2350", "accent": "#A9C8F5", "accentSoft": "#BED6F8", "primary": "#C92636", "border": "#D4D9E4", "chip": "#E2E6EE", "muted": "#5C677E", "body2": "#415276", "onDarkMuted": "#DBDEE5", "onDarkDim": "#ABB2C2", "bar": "#35466C", "barDone": "#566584"};
const BARS_BASE = [
  { key: 'p1all', num: 1, title: 'Grammar', titleSize: 38, dur: '4 months', span: 'Months 1–4 of 8', h: 88, label: 'Grammar', cx: 16.667, chip: 'CAD $899', backTitle: 'Full grammar course: Basic to Advanced', desc: 'Build your grammar step by step, from A1 to B2.', points: ['A1 → B2 in 4 months', '3 sessions per week', 'Max 10 students per batch'], price: 'CAD $899 · full course, 4 months', enroll: 'Phase 1 – Full grammar course, Basic → Advanced, 4 months (CAD $899)', front: 'linear-gradient(180deg, #6A79A0, #45557A)' },
  { key: 'p2', num: 2, title: 'Non-exam-specific practice: essential for learning to apply grammar concepts', titleSize: 19, dur: '1.5 months', span: 'Months 5–6.5 of 8', h: 33, label: 'Non-exam-specific practice', cx: 50, chip: 'CAD $450', backTitle: 'Non-exam-specific practice', desc: 'Very important practice that teaches you to apply grammar concepts in real-life French.', points: ['Speaking and writing practice', 'With a native speaker', '1.5 months'], price: 'CAD $450', enroll: 'Phase 2 – Non-exam-specific practice (CAD $450)', front: 'linear-gradient(180deg, #35466C, #1C2D55)' },
  { key: 'p3', num: 3, title: '1:1 session with Kohli', titleSize: 32, dur: '2.5 months', span: 'Months 6.5–8 of 8', h: 55, label: '1:1 session with Kohli', cx: 83.333, chip: 'CAD $45 / session', backTitle: '1:1 sessions with Vaibhav Kohli', desc: '1:1 exam-specific speaking and writing coaching to help you clear the TEF-TCF Canada exam.', points: ['Exam-specific speaking and writing', '1:1 with Vaibhav Kohli', '2.5 months'], price: 'CAD $45 per session', enroll: 'Phase 3 – 1:1 session with Kohli (CAD $45 per session)', front: 'linear-gradient(180deg, #E0384A, #B01E2D)' }
];
const GROUPS = [
  { name: 'A1–A2 · Months 1–2', items: ['Articles & gender', 'Être & avoir', 'Passé composé', 'COD / COI'] },
  { name: 'B1 · Month 3', items: ['Imparfait', 'Futur simple', 'Conditionnel', 'Subjonctif'] },
  { name: 'B2 · Month 4', items: ['Si-clauses', 'Passive voice', 'Reported speech', 'Connectors'] }
];
const PROGRESS = [50, 68.75, 100];
const WHY = [
  { title: 'Weekly 1:1 Access to Kohli', text: 'Direct 1:1 guidance with Kohli at least once every week, at all levels.', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  { title: 'Level Check-ins & Progress Assurance', text: 'Regular level check-ins, so you always know exactly where you stand.', icon: 'M3 3v18h18M7 15l4-4 3 3 6-6M20 8V4h-4' },
  { title: 'Structured Roadmap', text: 'A perfectly structured course that takes you step by step, from basic to advanced.', icon: 'M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18' },
  { title: 'All-Inclusive A–Z Material', text: 'Complete A-to-Z study material for every level of the course.', icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z' },
  { title: 'CLB 7+ Exam Toolkit', text: 'Exam-specific speaking and writing practice, plus ready-to-use templates to reach CLB 7 or higher.', icon: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.21 13.89 7 23l5-3 5 3-1.21-9.12', hot: true }
];
const MENU = [
  ['Home', '#top', 'M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  ['Courses', '#programs', 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z'],
  ['8-month timeline', '#timeline', 'M12 8v4l3 3M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
  ['Why Kohli?', '#why', 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z'],
  ['Our guarantee', '#guarantee', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  ['Results', '#results', 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.21 13.89 7 23l5-3 5 3-1.21-9.12'],
  ['Free lessons', '#free', 'M23 7l-7 5 7 5V7zM1 5h15v14H1z'],
  ['FAQ', '#faq', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
  ['Contact us', '#contact', 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6']
];
const FAQS_BASE = [
  { q: 'Which phase should I start with?', a: 'Most students start with Phase 1, the full grammar course from Basic to Advanced (A1 → B2). Already know some French? Send us your details and our team will tell you where to start.' },
  { q: 'How much does each phase cost?', a: 'Phase 1 – Grammar is CAD $899 for the full 4-month course. Phase 2 – Non-exam-specific practice is CAD $450. Phase 3 – 1:1 with Kohli is CAD $45 per session. All prices are in Canadian dollars.' },
  { q: 'How big are the batches?', a: 'Phase 1 batches have a maximum of 10 students, with 3 sessions per week. Phase 3 is fully 1:1 with Vaibhav Kohli.' },
  { q: 'Where do the classes happen?', a: 'Classes are live on Zoom. Your lesson and exercise PDFs are in your student portal.' },
  { q: 'How do I pay?', a: 'You pay securely with Stripe, in CAD. For Phase 3, our team sets up your session schedule first, then you pay CAD $45 per session.' },
  { q: 'What does the 8-month guarantee mean?', a: '100% guaranteed result in 8 months, as long as you turn on your video during every lecture, finish your homework before joining the class, and do your self-exercises.' }
];
function scrollToIdProto(id) { try { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 84, behavior: 'smooth' }); } catch (e) {} }
const CTA_BASE = [
  { n: 1, key: 'p1all', title: 'Full grammar course, Basic → Advanced', price: 'CAD $899', sub: 'A1 → B2 in 4 months · 3 sessions per week · max 10 students', cta: 'Enroll Now', accent: '#6A79A0' },
  { n: 3, key: 'p3', title: '1:1 with Kohli', price: 'CAD $45 / session', sub: 'Exam-specific speaking & writing, 1:1 · 2.5 months', cta: 'Book 1:1 session', accent: '#C92636' }
];
const CTA_MS = 5000;
const AUTO_MS = 3000;
const LINE = [[33.333, '50%'], [66.667, '70%'], [100, '100%']];
const PHASES_BASE = [
  { n: 1, range: 'M1 → M4', dur: '4 MONTHS', title: 'Grammar · Basic → Advanced', price: 'CAD $899',
    bg: 'linear-gradient(135deg, #EEF2FA, #DDE5F3)', ink: '#0E2350', label: '#45557A', sub: '#5C677E', track: '#6A79A0', pill: '#6A79A0',
    numBg: '#6A79A0', numInk: '#FFFFFF', ring: 'rgba(106,121,160,0.25)', chipBg: '#0E2350', chipInk: '#FFFFFF',
    rowBg: 'rgba(255,255,255,0.75)', rowBorder: 'rgba(106,121,160,0.25)', glow: 'radial-gradient(circle, rgba(106,121,160,0.18), transparent 70%)', shadow: '0 14px 30px rgba(14,35,80,0.06)', border: '1px solid #D4D9E4',
    stations: [['M1', 'A1–A2 grammar', 'Articles & gender · Être & avoir'], ['M2', 'A1–A2 grammar', 'Passé composé · COD / COI pronouns'], ['M3', 'B1 grammar', 'Imparfait · Futur simple · Conditionnel · Subjonctif'], ['M4', 'B2 grammar', 'Si-clauses · Passive voice · Reported speech']] },
  { n: 2, range: 'M5 → M6.5', dur: '1.5 MONTHS', title: 'Non-Exam-Specific Practice', price: 'CAD $450',
    bg: 'linear-gradient(135deg, #1C2D55, #0E2350)', ink: '#FFFFFF', label: '#A9C8F5', sub: '#DBDEE5', track: '#A9C8F5', pill: '#A9C8F5',
    numBg: '#A9C8F5', numInk: '#0E2350', ring: 'rgba(169,200,245,0.25)', chipBg: '#A9C8F5', chipInk: '#0E2350',
    rowBg: 'rgba(255,255,255,0.07)', rowBorder: 'rgba(255,255,255,0.14)', glow: 'radial-gradient(circle, rgba(169,200,245,0.25), transparent 70%)', shadow: '0 18px 36px rgba(14,35,80,0.25)', border: '0',
    stations: [['M5', 'Speaking & writing with a native speaker', 'Apply your grammar to real-life French'], ['M6.5', 'Phase 2 complete', 'Ready for 1:1 exam coaching']] },
  { n: 3, range: 'M6.5 → M8', dur: '2.5 MONTHS', title: '1:1 Session with Kohli', price: 'CAD $45 / session',
    bg: 'linear-gradient(135deg, #D83545, #A81E2C)', ink: '#FFFFFF', label: '#FFD9DC', sub: '#FFE7E9', track: '#FFFFFF', pill: '#FFFFFF',
    numBg: '#FFFFFF', numInk: '#C92636', ring: 'rgba(255,255,255,0.28)', chipBg: '#FFFFFF', chipInk: '#C92636',
    rowBg: 'rgba(255,255,255,0.1)', rowBorder: 'rgba(255,255,255,0.2)', glow: 'radial-gradient(circle, rgba(255,255,255,0.22), transparent 70%)', shadow: '0 18px 36px rgba(201,38,54,0.3)', border: '0',
    stations: [['M6.5', '1:1 exam coaching begins', 'Exam-specific speaking & writing with Vaibhav Kohli'], ['M8', 'TEF-TCF Canada ready', '8-month guaranteed result']] }
];
let lastEnter = 0;
const PRICE = { p1all: 'CAD $899', p2: 'CAD $450', p3: 'CAD $45 / session' };


const PLAN_OF = { p1all: 'p1', p2: 'p2', p3: 'p3' };
/** Swap the prototype's fixed prices for the ones set in Settings. */
function priced(text, s) {
  return String(text)
    .replace(/CAD \$899/g, money(s.price_p1_cents))
    .replace(/CAD \$450/g, money(s.price_p2_cents))
    .replace(/CAD \$45(?!\d)/g, money(s.price_p3_cents));
}
function deep(o, s) {
  if (typeof o === 'string') return priced(o, s);
  if (Array.isArray(o)) return o.map((x) => deep(x, s));
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'function' ? x : deep(x, s)]));
  return o;
}

export default function Home() {
  const s = useSettings();
  const { user } = useAuth();
  const BARS = deep(BARS_BASE, s);
  const PHASES = deep(PHASES_BASE, s);
  const CTA = deep(CTA_BASE, s).map((c) => ({ ...c, href: c.key === 'p3' ? '/enroll?plan=p3' : '/enroll?plan=p1' }));
  const FAQS = deep(FAQS_BASE, s).map((f) => (f.q === 'How big are the batches?' ? { ...f, a: f.a + ' You can see how many seats are left in each batch when you enrol.' } : f));

  const [st, setRaw] = useState({ sel: 0, flip: -1, cta: 0, ctaPaused: false, menu: false, sent: false, touch: false, wsel: 0, lineOn: false, hover: false, cErr: '', cBusy: false });
  const setState = useCallback((u) => setRaw((prev) => ({ ...prev, ...(typeof u === 'function' ? u(prev) : u) })), []);
  const autoTimer = useRef(null);
  const startAuto = useCallback(() => {
    clearInterval(autoTimer.current);
    autoTimer.current = setInterval(() => setState((s2) => {
      const why = s2.touch ? { wsel: (s2.wsel + 1) % WHY.length } : {};
      if (s2.hover) return why;
      if (!s2.lineOn) return { ...why, lineOn: true, sel: 0 };
      if (s2.sel >= BARS_BASE.length - 1) return { ...why, lineOn: false, sel: 0 };
      return { ...why, sel: s2.sel + 1 };
    }), AUTO_MS);
  }, [setState]);
  useEffect(() => {
    const ctaTimer = setInterval(() => setState((s2) => (s2.ctaPaused ? {} : { cta: (s2.cta + 1) % CTA_BASE.length })), CTA_MS);
    let touch = false;
    try { touch = window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    let stop = null;
    if (touch) {
      setState({ touch: true });
      stop = (e) => { if (e && e.pointerType === 'mouse') { setState({ touch: false }); try { window.removeEventListener('pointermove', stop); } catch (err) {} } };
      try { window.addEventListener('pointermove', stop); } catch (e) {}
    }
    startAuto();
    return () => { clearInterval(ctaTimer); clearInterval(autoTimer.current); if (stop) window.removeEventListener('pointermove', stop); };
  }, [setState, startAuto]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setState({ menu: false }); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setState]);

  const spa = (e) => {
    const href = e.currentTarget.getAttribute('href');
    if (!href || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault(); setState({ menu: false }); navigate(href);
  };
  const sendContact = async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const row = { kind: 'contact', full_name: f.full_name.value.trim(), whatsapp: f.whatsapp.value.trim(), email: f.email.value.trim(), interest: f.interest.value, message: f.message.value.trim() };
    if (!row.full_name || digits(row.whatsapp).length < 7 || !isEmail(row.email)) { setState({ cErr: 'Please enter your name, WhatsApp number and a valid email.' }); return; }
    setState({ cBusy: true, cErr: '' });
    const { error } = await supabase.from('inquiries').insert(row);
    if (error) setState({ cBusy: false, cErr: /several messages|lot of messages|shorten/i.test(error.message || '') ? error.message : 'Sorry, your message could not be sent. Please try again or message us on WhatsApp.' });
    else { f.reset(); setState({ cBusy: false, sent: true }); }
  };
  const loginHref = user ? '/portal' : '/login';
  const extra = {
    spa, loginHref, consultHref: '/consultation', startHref: '/enroll?plan=p1', year: new Date().getFullYear(),
    loginLabel: user ? 'My portal' : 'Student login', loginLabel2: user ? 'Open my portal' : 'Student portal login',
    consultShort: '$' + Math.round(Number(s.price_consult_cents) / 100),
    waShow: !!s.contact_whatsapp, waText: s.contact_whatsapp, waHref: waLink(s.contact_whatsapp || ''),
    mailShow: !!s.contact_email, mailText: s.contact_email, mailHref: 'mailto:' + (s.contact_email || ''),
    interestOptions: [`1:1 consultation with Kohli (${money(s.price_consult_cents).replace("CAD ", "")})`, 'Full 8-month program', `Phase 1 – Grammar (${money(s.price_p1_cents)})`,
      `Phase 2 – Non-exam-specific practice (${money(s.price_p2_cents)})`, `Phase 3 – 1:1 with Kohli (${money(s.price_p3_cents)} / session)`],
    contactErr: st.cErr, contactErrShow: !!st.cErr, contactBusy: st.cBusy, contactLabel: st.cBusy ? 'Sending…' : 'Send message',
  };
  const v = (() => {
    const t = T;
    const k = st.sel;
    const f = st.flip;
    return {
      ...extra,
      t,
      bars: BARS.map((b, i) => {
        const on = i === k;
        return {
          num: b.num, title: b.title, label: b.label, shine: i === 2 ? 'block' : 'none', pulse: i === 2 ? 'nkBarGlow 2.2s ease-in-out infinite' : 'none', titleSize: b.titleSize, dur: b.dur, span: b.span, h: b.h, cx: b.cx, top: 100 - b.h,
          descShow: b.desc ? 'block' : 'none', chip: b.chip, backTitle: b.backTitle, desc: b.desc, points: b.points, price: b.price, front: b.front,
          priceSize: b.price.length > 20 ? 15 : 22,
          topicsShow: i === 0 ? 'block' : 'none',
          groups: i === 0 ? GROUPS.map((g) => ({ name: g.name, line: g.items.join(' · ') })) : [],
          aria: 'Phase ' + b.num + ': ' + b.title + ', ' + b.dur + '. Show details',
          pressed: i === f ? 'true' : 'false', zc: (st.touch && st.lineOn && i === st.sel) ? 'is-z' : '',
          rot: 'none',
          delay: (0.18 * i).toFixed(2),
          chipDelay: (0.9 + 0.2 * i).toFixed(2),
          floatDelay: (0.4 * i).toFixed(1),
          chipBg: on ? t.primary : '#FFFFFF',
          chipFg: on ? '#FFFFFF' : t.ink,
          chipBorder: on ? t.primary : t.border,
          glow: on ? '0 -10px 36px rgba(201,38,54,0.28)' : 'none',
          backBorder: on ? t.primary : t.dark,
          labelColor: on ? t.primary : t.muted,
          pick: () => { setState({ sel: i, lineOn: true }); startAuto(); },
          hov: () => setState((s) => (s.touch ? {} : { sel: i, lineOn: true, hover: true })),
          enter: () => { lastEnter = Date.now(); setState({ sel: i, flip: i, lineOn: true }); },
          leave: () => setState((s) => (s.flip === i ? { flip: -1 } : {})),
          toggle: () => { const fresh = Date.now() - lastEnter < 500; setState((s) => ({ sel: i, lineOn: true, flip: fresh ? i : (s.flip === i ? -1 : i) })); }
        };
      }),
      progress: PROGRESS[k],
      barsLeave: () => { setState((s) => (s.touch ? {} : { hover: false, lineOn: false, sel: 0 })); startAuto(); },
      ticks: [[0, '0%'], [33.333, '50%'], [66.667, '70%'], [100, '100%']].map(([pos, label], i) => {
        const reached = i === 0 || (st.lineOn && i <= k + 1);
        return { pos, label, shift: i === 0 ? '0' : (i === 3 ? '-100%' : '-50%'), color: reached ? T.primary : T.muted, mark: reached ? T.primary : '#ABB2C2' };
      }),
      lineW: st.lineOn ? LINE[k][0] : 0, linePct: st.lineOn ? LINE[k][1] : '0%', chipX: st.lineOn ? '50%' : 'calc(100% - 8px)', runShow: st.lineOn ? 'block' : 'none',
      cards: BARS.map((b, i) => ({ show: i === k ? 'block' : 'none', num: b.num, span: b.span, dur: b.dur, title: b.backTitle, desc: b.desc, descShow: b.desc ? 'block' : 'none', points: b.points, topicsShow: i === 0 ? 'block' : 'none', groups: i === 0 ? GROUPS : [] })),
      why: WHY.map((w, i) => ({
        num: '0' + (i + 1), title: w.title, text: w.text, icon: w.icon, delay: (0.1 * i).toFixed(1),
        on: st.touch && i === st.wsel ? 'is-on' : '', pick: () => setState({ wsel: i }),
        bg: w.hot ? 'linear-gradient(160deg, #D83545, #A81E2C)' : (i % 2 ? '#0E2350' : '#FFFFFF'),
        ink: w.hot || i % 2 ? '#FFFFFF' : '#0E2350',
        sub: w.hot ? '#FFE7E9' : (i % 2 ? '#DBDEE5' : '#5C677E'),
        border: w.hot || i % 2 ? 'transparent' : '#D4D9E4',
        iconBg: w.hot ? '#FFFFFF' : (i % 2 ? '#A9C8F5' : '#FBEAEB'),
        iconInk: w.hot ? '#C92636' : (i % 2 ? '#0E2350' : '#C92636'),
        numInk: w.hot ? 'rgba(255,255,255,0.35)' : (i % 2 ? 'rgba(169,200,245,0.35)' : '#D4D9E4')
      })),
      results: Array.from({ length: 16 }, () => ({ alt: 'TEF Canada result of a French with Kohli student' })),
      menuItems: MENU.map((m) => ({ label: m[0], href: m[1], icon: m[2], go: (e) => { try { if (e && e.preventDefault) e.preventDefault(); } catch (err) {} setState({ menu: false }); if (m[1] === '#top') { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) {} } else { scrollToIdProto(m[1].slice(1)); } } })),
      openMenu: () => setState({ menu: true }),
      closeMenu: () => setState({ menu: false }),
      menuExpanded: st.menu ? 'true' : 'false',
      menuHidden: st.menu ? 'false' : 'true',
      drawerX: st.menu ? '0' : '105%',
      drawerVis: st.menu ? 'visible' : 'hidden',
      overlayOpacity: st.menu ? 1 : 0,
      overlayEvents: st.menu ? 'auto' : 'none',
      faqs: FAQS,
      sentShow: st.sent ? 'flex' : 'none',
      formShow: st.sent ? 'none' : 'flex',
      sendContact: () => setState({ sent: true }),
      resetContact: () => setState({ sent: false }),
      ctaX: st.cta * 100,
      ctaCount: (st.cta + 1) + ' / ' + CTA.length,
      ctaSlides: CTA.map((c, i) => Object.assign({}, c, { aria: (i + 1) + ' of ' + CTA.length, go: () => remember(c.key) })),
      ctaDots: CTA.map((c, i) => ({ w: i === st.cta ? 36 : 10, fill: i === st.cta ? 'block' : 'none', anim: i === st.cta && !st.ctaPaused ? 'nkProg ' + (CTA_MS / 1000) + 's linear both' : 'none', aria: 'Show phase ' + (i + 1), go: () => setState({ cta: i }) })),
      ctaPrev: () => setState((s) => ({ cta: (s.cta + CTA.length - 1) % CTA.length })),
      ctaNext: () => setState((s) => ({ cta: (s.cta + 1) % CTA.length })),
      ctaPause: () => setState({ ctaPaused: true }),
      ctaPlay: () => setState({ ctaPaused: false }),
      phases: (() => { let k2 = 0; const keys = ['p1all', 'p2', 'p3']; return PHASES.map((ph, pi) => Object.assign({}, ph, { buy: () => remember(keys[pi]), aria: (pi === 2 ? 'Book 1:1 sessions with Kohli, ' : 'Enroll in Phase ' + ph.n + ', ') + ph.price, delay: (0.15 * pi).toFixed(2), stations: ph.stations.map((st) => ({ m: st[0], title: st[1], sub: st[2], delay: ((k2++) * 1.1).toFixed(1) })) })); })(),
      enroll: () => remember(BARS[k].key), cardCta: BARS[k].key === 'p3' ? 'Book 1:1 sessions' : 'Enroll now',
      enrollLabel: BARS[k].enroll,
      book: () => remember('consult'),
      startEight: () => remember('p1all'),
      toTimeline: (e) => { try { if (e && e.preventDefault) e.preventDefault(); const el = document.getElementById('timeline'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 84, behavior: 'smooth' }); } catch (err) {} },
      goLogin: () => { try { window.localStorage.setItem('fwk-screen', 'login'); } catch (e) {} }
    };
  
  })();
  v.phases = v.phases.map((ph, pi) => ({ ...ph, href: ['/enroll?plan=p1', '/enroll?plan=p2', '/enroll?plan=p3'][pi] }));
  v.enrollHref = '/enroll?plan=' + PLAN_OF[BARS_BASE[st.sel].key];
  v.sendContact = sendContact;

  return (
<div id={"top"} className={"home-proto"} style={{fontFamily: "Manrope, sans-serif", background: v.t.bg, color: v.t.ink, fontSize: "16px", lineHeight: "1.55", minWidth: "0", overflowX: "hidden"}}>


<nav style={{position: "sticky", top: "0", zIndex: "50", background: "rgba(255,255,255,0.94)", WebkitBackdropFilter: "blur(10px)", backdropFilter: "blur(10px)", borderBottom: `1px solid ${v.t.border}`}}>
<div className={"nk-navin"} style={{maxWidth: "1240px", margin: "0 auto", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px"}}>
<a href={"#top"} style={{textDecoration: "none", display: "flex", alignItems: "center", gap: "11px", color: v.t.ink}}>
<span className={"nk-logo"} aria-hidden={"true"} style={{width: "44px", height: "44px", borderRadius: "50%", background: v.t.dark, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 3px #FFFFFF, 0 0 0 5px ${v.t.primary}`, flex: "0 0 auto"}}><svg width={"22"} height={"26"} viewBox={"0 0 26 30"} fill={"#FFFFFF"}><path d={"M12 1h2v4h-2zM11 5h4l1 8h-6zM8.5 13h9v1.6h-9zM9.5 14.6h7l2 7h-11zM7 21.6h12v1.6H7zM8 23.2h10l3 6.3h-4.2q-1.2-3.4-3.8-3.4t-3.8 3.4H5z"}></path></svg></span>
<span style={{display: "flex", flexDirection: "column", lineHeight: "1"}}><span className={"nk-brand"} style={{fontWeight: "800", fontSize: "22px", letterSpacing: "-0.02em"}}>French with <span style={{color: v.t.primary}}>Kohli</span></span><span className={"nk-brandsub"} style={{fontSize: "10px", fontWeight: "800", letterSpacing: "0.22em", color: v.t.muted, marginTop: "5px"}}>TEF CANADA · TCF CANADA</span></span>
</a>
<div className={"nk-navlinks"} style={{display: "flex", alignItems: "center", gap: "28px", fontSize: "15px", fontWeight: "700"}}>
<a className={"nk-link"} href={"#top"} style={{textDecoration: "none", color: v.t.body2}}>Home</a>
<a className={"nk-link"} href={"#programs"} style={{textDecoration: "none", color: v.t.body2}}>Courses</a>
<a className={"nk-link"} href={v.loginHref} onClick={v.spa} style={{textDecoration: "none", color: v.t.body2}}>{v.loginLabel}</a>
</div>
<div style={{display: "flex", alignItems: "center", gap: "10px"}}>
<a className={"nk-btn nk-navbook"} href={v.consultHref} onClick={v.spa} style={{textDecoration: "none", display: "inline-flex", whiteSpace: "nowrap", alignItems: "center", gap: "8px", background: v.t.primary, color: "#FFFFFF", fontWeight: "800", fontSize: "13.5px", padding: "9px 15px", borderRadius: "999px", boxShadow: "0 6px 16px rgba(201,38,54,0.28)"}}>
<span className={"nk-dot"} aria-hidden={"true"} style={{width: "7px", height: "7px", borderRadius: "50%", background: "#FFFFFF", animation: "nkPulse 1.8s ease-out infinite"}}></span>Book 1:1 consultation ({v.consultShort})</a>
<button type={"button"} onClick={v.openMenu} aria-label={"Open menu"} aria-expanded={v.menuExpanded} style={{width: "42px", height: "42px", borderRadius: "12px", border: `1px solid ${v.t.border}`, background: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "4px", padding: "0", cursor: "pointer"}}>
<span aria-hidden={"true"} style={{width: "18px", height: "2px", borderRadius: "2px", background: v.t.ink}}></span>
<span aria-hidden={"true"} style={{width: "18px", height: "2px", borderRadius: "2px", background: v.t.ink}}></span>
<span aria-hidden={"true"} style={{width: "18px", height: "2px", borderRadius: "2px", background: v.t.ink}}></span>
</button>
</div>
</div>
</nav>


<div onClick={v.closeMenu} aria-hidden={"true"} style={{position: "fixed", inset: "0", zIndex: "90", background: "rgba(14,35,80,0.45)", WebkitBackdropFilter: "blur(2px)", backdropFilter: "blur(2px)", opacity: v.overlayOpacity, pointerEvents: v.overlayEvents, transition: "opacity .3s ease"}}></div>
<aside aria-label={"Site menu"} aria-hidden={v.menuHidden} style={{position: "fixed", top: "0", right: "0", bottom: "0", zIndex: "100", width: "min(340px, 88vw)", background: "#FFFFFF", boxShadow: "-20px 0 50px rgba(14,35,80,0.25)", transform: `translateX(${v.drawerX})`, transition: "transform .35s cubic-bezier(.3,.9,.3,1)", display: "flex", flexDirection: "column", visibility: v.drawerVis}}>
<div style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 20px", borderBottom: `1px solid ${v.t.border}`}}>
<p style={{fontWeight: "800", fontSize: "18px"}}>French with <span style={{color: v.t.primary}}>Kohli</span></p>
<button type={"button"} onClick={v.closeMenu} aria-label={"Close menu"} style={{width: "38px", height: "38px", borderRadius: "10px", border: `1px solid ${v.t.border}`, background: "#FFFFFF", color: v.t.ink, fontSize: "20px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center"}}>×</button>
</div>
<nav style={{flex: "1 1 auto", overflowY: "auto", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "2px"}}>
{(v.menuItems || []).map((mi, mi__i) => <React.Fragment key={mi__i}>
<a className={"nk-mi"} href={mi.href} onClick={mi.go} style={{display: "flex", alignItems: "center", gap: "14px", textDecoration: "none", color: v.t.ink, fontWeight: "700", fontSize: "15.5px", padding: "12px 12px", borderRadius: "12px"}}>
<span aria-hidden={"true"} style={{width: "36px", height: "36px", borderRadius: "10px", background: v.t.bg, color: v.t.primary, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto"}}><svg width={"18"} height={"18"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"2"} strokeLinecap={"round"} strokeLinejoin={"round"}><path d={mi.icon}></path></svg></span>{mi.label}</a>
</React.Fragment>)}
</nav>
<div style={{padding: "16px 20px 22px", borderTop: `1px solid ${v.t.border}`, display: "flex", flexDirection: "column", gap: "10px"}}>
<a href={v.loginHref} onClick={v.spa} style={{textDecoration: "none", textAlign: "center", border: `1px solid ${v.t.border}`, color: v.t.ink, fontWeight: "800", padding: "12px", borderRadius: "12px"}}>{v.loginLabel2}</a>
<a href={v.consultHref} onClick={v.spa} style={{textDecoration: "none", textAlign: "center", background: v.t.primary, color: "#FFFFFF", fontWeight: "800", padding: "12px", borderRadius: "12px"}}>Book 1:1 consultation ({v.consultShort})</a>
</div>
</aside>


<section style={{position: "relative", overflow: "hidden", background: v.t.dark}}>
<div aria-hidden={"true"} style={{position: "absolute", inset: "0", background: "radial-gradient(900px 500px at 85% 10%, rgba(169,200,245,0.22), transparent 60%), radial-gradient(700px 420px at 0% 100%, rgba(201,38,54,0.28), transparent 60%)"}}></div>
<div aria-hidden={"true"} style={{position: "absolute", top: "0", left: "0", right: "0", height: "6px", display: "flex"}}><span style={{flex: "1", background: "#1F4FA8"}}></span><span style={{flex: "1", background: "#FFFFFF"}}></span><span style={{flex: "1", background: v.t.primary}}></span></div>
<div className={"nk-hero"} style={{position: "relative", maxWidth: "1000px", margin: "0 auto", padding: "34px 24px 38px", textAlign: "center", color: "#FFFFFF"}}>
<span className={"nk-htag"} style={{display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.22)", padding: "7px 16px", borderRadius: "999px", fontSize: "13px", fontWeight: "800", letterSpacing: "0.14em", whiteSpace: "nowrap", maxWidth: "100%", boxSizing: "border-box", color: v.t.accentSoft, animation: "nkIn .7s ease both"}}>TEF-TCF CANADA · 8-MONTH GUARANTEED RESULT</span>
<h1 style={{fontFamily: "Anton, Impact, sans-serif", fontWeight: "400", textTransform: "uppercase", fontSize: "clamp(32px, 4.4vw, 62px)", lineHeight: "1.05", letterSpacing: "0.005em", marginTop: "14px", animation: "nkIn .8s ease .1s both"}}>Complete your <span style={{color: v.t.accent}}>French journey</span> in <span style={{position: "relative", display: "inline-block", isolation: "isolate", color: "#FFFFFF"}}>8 months<span aria-hidden={"true"} style={{position: "absolute", left: "0", right: "0", bottom: "2px", height: "8px", background: v.t.primary, zIndex: "-1", transformOrigin: "left", animation: "nkProg 0.9s cubic-bezier(.2,.8,.2,1) .6s both"}}></span></span></h1>
<div style={{display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "10px", marginTop: "20px", animation: "nkIn .8s ease .3s both"}}>

<a className={"nk-btn"} href={"#timeline"} onClick={v.toTimeline} style={{position: "relative", overflow: "hidden", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "8px", background: v.t.primary, color: "#FFFFFF", fontWeight: "800", fontSize: "16px", padding: "14px 28px", borderRadius: "12px", boxShadow: "0 14px 30px rgba(201,38,54,0.45)", animation: "nkPulse 2.4s ease-out infinite"}}><span aria-hidden={"true"} style={{position: "absolute", top: "0", bottom: "0", left: "0", width: "30%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)", animation: "nkShine 3s ease-in-out infinite"}}></span>See the 8-month path</a>
</div>
</div>
</section>


<section id={"programs"} style={{padding: "40px 24px 36px", scrollMarginTop: "80px"}}>
<div style={{maxWidth: "1240px", margin: "0 auto"}}>
<div style={{textAlign: "center", maxWidth: "860px", margin: "0 auto"}}>
<h2 style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(26px, 3.4vw, 42px)", lineHeight: "1.12", textAlign: "center"}}>Three phases. One goal</h2>
<p style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(26px, 3.4vw, 42px)", lineHeight: "1.12", color: v.t.primary, textAlign: "center"}}>Clear the TEF-TCF Canada exam</p>
</div>

<div className={"nk-graphbox"} style={{marginTop: "22px", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderRadius: "26px", padding: "20px 24px", boxShadow: "0 24px 50px rgba(14,35,80,0.08)"}}>
<div className={"nk-graphrow"} style={{display: "flex", flexWrap: "wrap", gap: "26px", alignItems: "stretch", marginTop: "6px"}}>
<div style={{flex: "1 1 520px", minWidth: "0"}}>
<p style={{fontWeight: "800", fontSize: "14px", color: v.t.muted}}>Level ↑</p>
<div className={"nk-topline"} aria-hidden={"true"} style={{position: "relative", height: "30px", margin: "22px 7px 0"}}>
<div className={"nk-ltrack"} style={{position: "absolute", left: "0", right: "0", top: "50%", height: "8px", marginTop: "-4px", backgroundImage: "radial-gradient(circle, #8A93A8 3px, transparent 3.5px)", backgroundSize: "16px 8px", backgroundRepeat: "repeat-x", backgroundPosition: "0 50%"}}></div>
<div style={{position: "absolute", left: "0", top: "0", bottom: "0", width: `${v.lineW}%`, transition: "width .8s cubic-bezier(.3,.9,.3,1)"}}>
<div style={{position: "absolute", left: "0", right: "0", top: "50%", height: "6px", marginTop: "-3px", borderRadius: "6px", background: `linear-gradient(90deg, #E0485A, ${v.t.primary})`, boxShadow: "0 0 10px rgba(201,38,54,0.45)"}}></div>
<span style={{display: v.runShow, position: "absolute", top: "50%", left: "0", width: "0", height: "0", margin: "-6px 0 0 -5px", borderTop: "6px solid transparent", borderBottom: "6px solid transparent", borderLeft: "10px solid #FFFFFF", filter: "drop-shadow(0 0 4px rgba(201,38,54,0.9))", animation: "nkRunX 2.6s ease-in-out infinite"}}></span>
<span style={{position: "absolute", top: "50%", right: "0", width: "0", height: "0", margin: "-11px -16px 0 0", borderTop: "11px solid transparent", borderBottom: "11px solid transparent", borderLeft: `18px solid ${v.t.primary}`, filter: "drop-shadow(0 2px 4px rgba(201,38,54,0.45))"}}></span>
<span style={{position: "absolute", bottom: "100%", right: "0", transform: `translate(${v.chipX}, 2px)`, background: v.t.primary, color: "#FFFFFF", fontSize: "12px", fontWeight: "800", padding: "3px 8px", borderRadius: "8px", whiteSpace: "nowrap"}}>{v.linePct}</span>
</div>
</div>
<div className={"nk-ticks"} aria-hidden={"true"} style={{position: "relative", height: "22px", margin: "4px 7px 0"}}>
{(v.ticks || []).map((k, k__i) => <React.Fragment key={k__i}>
<span style={{position: "absolute", top: "-17px", left: `${k.pos}%`, width: "3px", height: "12px", marginLeft: "-1.5px", borderRadius: "2px", background: k.mark}}></span>
<span className={"nk-tick"} style={{position: "absolute", top: "2px", left: `${k.pos}%`, transform: `translateX(${k.shift})`, fontSize: "13px", fontWeight: "800", color: k.color, whiteSpace: "nowrap", transition: "color .4s"}}>{k.label}</span>
</React.Fragment>)}
</div>
<div className={"nk-stage"} style={{position: "relative", height: "330px", marginTop: "10px", borderBottom: `2px solid ${v.t.ink}`, backgroundImage: `repeating-linear-gradient(0deg, ${v.t.border} 0 1px, transparent 1px 66px)`}}>
<div className={"nk-cols"} onMouseLeave={v.barsLeave} style={{position: "absolute", inset: "0", display: "flex", alignItems: "stretch", zIndex: "1"}}>
{(v.bars || []).map((b, b__i) => <React.Fragment key={b__i}>
<div className={"nk-col"} style={{flex: "1 1 0", minWidth: "0", padding: "0 7px", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "stretch"}}>
<button type={"button"} className={`nk-flip ${b.zc}`} aria-label={b.aria} aria-pressed={b.pressed} onMouseEnter={b.hov} onFocus={b.pick} onClick={b.pick} style={{position: "relative", display: "block", width: "100%", padding: "0", border: "0", margin: "0", background: "none", font: "inherit", color: "inherit", textAlign: "left", height: `${b.h}%`, perspective: "1600px", cursor: "pointer", transformOrigin: "bottom", animation: `nkGrow 1s cubic-bezier(.2,.8,.2,1) ${b.delay}s both`}}>
<div className={"nk-inner"} style={{position: "relative", width: "100%", height: "100%", transformStyle: "preserve-3d", transform: b.rot}}>

<div style={{position: "absolute", inset: "0", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", borderRadius: "14px 14px 0 0", overflow: "hidden", background: b.front, color: "#FFFFFF", padding: "14px 16px 12px", display: "flex", flexDirection: "column", boxShadow: b.glow, animation: b.pulse}}>
<span aria-hidden={"true"} style={{display: b.shine, position: "absolute", top: "-10%", bottom: "-10%", left: "0", width: "46%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.18) 30%, rgba(255,255,255,0.62) 50%, rgba(255,255,255,0.18) 70%, transparent)", animation: "nkShine 2.2s cubic-bezier(.45,.05,.35,1) .4s infinite"}}></span><span aria-hidden={"true"} className={"nk-spark"} style={{display: b.shine, top: "16%", right: "14%", animationDelay: ".2s"}}>✦</span><span aria-hidden={"true"} className={"nk-spark"} style={{display: b.shine, top: "46%", right: "30%", fontSize: "14px", animationDelay: "1.1s"}}>✦</span>
<span className={"nk-bbadge"} style={{position: "relative", alignSelf: "flex-start", background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "999px", padding: "4px 11px", fontSize: "11.5px", fontWeight: "800", letterSpacing: "0.14em"}}>PHASE {b.num}</span>
<div style={{position: "relative", marginTop: "auto"}}>
<p className={"nk-bdur"} style={{fontFamily: "Anton, Impact, sans-serif", fontSize: "clamp(22px, 2.4vw, 30px)", lineHeight: "1"}}>{b.dur}</p>
<p className={"nk-bspan"} style={{fontSize: "12.5px", fontWeight: "700", opacity: "0.85", marginTop: "3px"}}>{b.span}</p>
</div>
</div>
</div>
</button>
</div>
</React.Fragment>)}
</div>
</div>


<div className={"nk-labels"} style={{display: "flex", marginTop: "10px"}}>
{(v.bars || []).map((b, b__i) => <React.Fragment key={b__i}>
<div style={{flex: "1 1 0", minWidth: "0", padding: "0 7px", textAlign: "center"}}>
<p style={{fontSize: "12px", fontWeight: "800", letterSpacing: "0.14em", color: b.labelColor, transition: "color .3s ease"}}>PHASE {b.num}</p>
<p style={{fontSize: "14px", fontWeight: "700", lineHeight: "1.35", color: v.t.ink, marginTop: "3px"}}>{b.label}</p>
</div>
</React.Fragment>)}
</div>

</div>


<div className={"nk-cardcol"} style={{flex: "1 1 360px", maxWidth: "440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px"}}>
<div className={"nk-card"} style={{flex: "1 1 auto", minWidth: "0", position: "relative", overflow: "hidden", background: v.t.dark, color: "#FFFFFF", borderRadius: "22px", padding: "22px 22px 20px", boxShadow: "0 22px 46px rgba(14,35,80,0.22)"}}>
<div aria-hidden={"true"} style={{position: "absolute", right: "-70px", top: "-70px", width: "240px", height: "240px", borderRadius: "50%", background: "radial-gradient(circle, rgba(169,200,245,0.22), transparent 70%)"}}></div>
{(v.cards || []).map((c, c__i) => <React.Fragment key={c__i}>
<div style={{display: c.show, position: "relative", animation: "nkIn .45s ease both"}}>
<div style={{display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
<span className={"nk-cphase"} style={{background: v.t.primary, padding: "8px 18px", borderRadius: "999px", fontSize: "26px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "0.06em"}}>PHASE {c.num}</span>
<span style={{fontSize: "13px", fontWeight: "700", color: v.t.onDarkDim}}>{c.span}</span>
</div>
<p className={"nk-cdur"} style={{fontFamily: "Anton, Impact, sans-serif", fontSize: "22px", lineHeight: "1", marginTop: "14px", color: v.t.accent}}>{c.dur}</p>
<p style={{fontSize: "20px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px"}}>{c.title}</p>
<p style={{display: c.descShow, fontSize: "15px", color: v.t.onDarkMuted, marginTop: "8px", lineHeight: "1.5"}}>{c.desc}</p>
<ul style={{listStyle: "none", padding: "0", margin: "16px 0 0", display: "flex", flexDirection: "column", gap: "9px"}}>
{(c.points || []).map((pt, pt__i) => <React.Fragment key={pt__i}><li style={{display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "15px", fontWeight: "600"}}><span aria-hidden={"true"} style={{flex: "0 0 auto", width: "20px", height: "20px", borderRadius: "50%", background: v.t.accent, color: v.t.ink, fontSize: "12px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center", marginTop: "2px"}}>✓</span>{pt}</li></React.Fragment>)}
</ul>
</div>
</React.Fragment>)}
</div>
<a className={"nk-cenroll"} href={v.enrollHref} onClick={v.spa} style={{textDecoration: "none", alignSelf: "center", flex: "0 0 auto", height: "auto", lineHeight: "1.2", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px", background: v.t.primary, color: "#FFFFFF", fontWeight: "800", fontSize: "16px", padding: "13px 28px", borderRadius: "12px", boxShadow: "0 10px 22px rgba(201,38,54,0.3)", boxSizing: "border-box", minHeight: "48px", whiteSpace: "nowrap"}}>{v.cardCta}</a>
</div>
</div>
</div>


<div onMouseEnter={v.ctaPause} onMouseLeave={v.ctaPlay} style={{marginTop: "36px", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderRadius: "22px", boxShadow: "0 18px 40px rgba(14,35,80,0.07)", overflow: "hidden"}}>
<div style={{position: "relative", overflow: "hidden"}}>
<div style={{display: "flex", transform: `translateX(-${v.ctaX}%)`, transition: "transform .6s cubic-bezier(.65,0,.25,1)"}}>
{(v.ctaSlides || []).map((c, c__i) => <React.Fragment key={c__i}>
<div className={"nk-cta-slide"} role={"group"} aria-roledescription={"slide"} aria-label={c.aria} style={{flex: "0 0 100%", minWidth: "0", boxSizing: "border-box", padding: "24px 28px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "18px", borderLeft: "0"}}>
<div style={{flex: "1 1 360px", minWidth: "0"}}>
<p style={{fontSize: "12px", fontWeight: "800", letterSpacing: "0.14em", color: v.t.primary}}>READY TO START?</p>
<p style={{fontSize: "20px", fontWeight: "800", lineHeight: "1.3", marginTop: "4px"}}>{c.title} <span style={{color: v.t.primary}}>({c.price})</span></p>
<p style={{fontSize: "14px", color: v.t.muted, marginTop: "4px"}}>{c.sub}</p>
</div>
<div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: "8px"}}>
<a className={"nk-btn"} href={c.href} onClick={v.spa} style={{position: "relative", overflow: "hidden", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "10px", background: v.t.primary, color: "#FFFFFF", fontWeight: "800", fontSize: "18px", padding: "16px 36px", borderRadius: "12px", boxShadow: "0 12px 26px rgba(201,38,54,0.3)", whiteSpace: "nowrap"}}><span aria-hidden={"true"} style={{position: "absolute", top: "0", bottom: "0", left: "0", width: "30%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)", animation: "nkShine 3s ease-in-out infinite"}}></span>{c.cta}</a>
<p style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: "700", color: v.t.muted}}><svg width={"12"} height={"12"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"2.5"} aria-hidden={"true"}><rect x={"4"} y={"11"} width={"16"} height={"10"} rx={"2"}></rect><path d={"M8 11V7a4 4 0 0 1 8 0v4"}></path></svg>Secure payment via Stripe · Prices in CAD</p>
</div>
</div>
</React.Fragment>)}
</div>
</div>
<div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "12px 28px", borderTop: `1px solid ${v.t.border}`, background: v.t.bg}}>
<div style={{display: "flex", alignItems: "center", gap: "8px"}}>
{(v.ctaDots || []).map((d, d__i) => <React.Fragment key={d__i}>
<button type={"button"} onClick={d.go} aria-label={d.aria} className={"nk-cdot"} style={{position: "relative", width: `${d.w}px`, height: "44px", padding: "0 19px", boxSizing: "content-box", border: "0", background: "transparent", cursor: "pointer", transition: "width .3s ease"}}><span aria-hidden={"true"} style={{position: "absolute", left: "19px", right: "19px", top: "18px", height: "8px", borderRadius: "99px", background: "#D4D9E4", overflow: "hidden"}}><span style={{position: "absolute", inset: "0", background: v.t.primary, transformOrigin: "left", display: d.fill, animation: d.anim}}></span></span></button>
</React.Fragment>)}
<span style={{fontSize: "13px", fontWeight: "700", color: v.t.muted, marginLeft: "6px"}}>{v.ctaCount}</span>
</div>
<div style={{display: "flex", gap: "8px"}}>
<button type={"button"} onClick={v.ctaPrev} aria-label={"Previous plan"} className={"nk-carr"} style={{width: "36px", height: "36px", borderRadius: "50%", border: `1px solid ${v.t.border}`, background: "#FFFFFF", color: v.t.ink, fontSize: "18px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center"}}>‹</button>
<button type={"button"} onClick={v.ctaNext} aria-label={"Next plan"} className={"nk-carr"} style={{width: "36px", height: "36px", borderRadius: "50%", border: `1px solid ${v.t.border}`, background: "#FFFFFF", color: v.t.ink, fontSize: "18px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center"}}>›</button>
</div>
</div>
</div>


<div id={"timeline"} style={{marginTop: "64px", scrollMarginTop: "90px"}}>
<div style={{textAlign: "center", maxWidth: "720px", margin: "0 auto"}}>
<span style={{fontSize: "13px", fontWeight: "800", letterSpacing: "0.16em", color: v.t.primary}}>MONTH BY MONTH</span>
<h2 style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(24px, 2.6vw, 34px)", lineHeight: "1.15", marginTop: "4px"}}>Your 8 months, <span style={{color: v.t.primary}}>M1 → M8</span></h2>
</div>
<div className={"nk-metro"} style={{position: "relative", margin: "28px 0 0", display: "flex", flexDirection: "column", gap: "12px"}}>
{(v.phases || []).map((ph, ph__i) => <React.Fragment key={ph__i}>
<div style={{position: "relative", overflow: "hidden", borderRadius: "22px", background: ph.bg, color: ph.ink, padding: "22px 24px 20px 96px", boxShadow: ph.shadow, border: ph.border, animation: `nkIn .7s ease ${ph.delay}s both`}}>
<div aria-hidden={"true"} style={{position: "absolute", right: "-60px", top: "-60px", width: "220px", height: "220px", borderRadius: "50%", background: ph.glow}}></div>
<div className={"nk-ptrack"} aria-hidden={"true"} style={{position: "absolute", left: "44px", top: "30px", bottom: "26px", width: "4px", backgroundImage: `repeating-linear-gradient(180deg, ${ph.track} 0 8px, transparent 8px 14px)`, backgroundSize: "4px 28px", animation: "nkFlow .9s linear infinite"}}></div>
<span className={"nk-pnum"} aria-hidden={"true"} style={{position: "absolute", left: "26px", top: "18px", width: "40px", height: "40px", borderRadius: "50%", background: ph.numBg, color: ph.numInk, fontFamily: "Anton, Impact, sans-serif", fontSize: "20px", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 5px ${ph.ring}`}}>{ph.n}</span>
<div className={"nk-phead"} style={{position: "relative", display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "10px"}}>
<div style={{minWidth: "0"}}>
<p className={"nk-plabel"} style={{fontSize: "12px", fontWeight: "800", letterSpacing: "0.14em", color: ph.label}}>PHASE {ph.n} · {ph.range} · {ph.dur}</p>
<h3 style={{fontFamily: "Anton, Impact, sans-serif", fontWeight: "400", textTransform: "uppercase", fontSize: "30px", lineHeight: "1.1", letterSpacing: "0.01em", marginTop: "4px"}}>{ph.title}</h3>
</div>
<a href={ph.href} onClick={v.spa} className={"nk-pricebtn"} aria-label={ph.aria} style={{position: "relative", display: "inline-block", textDecoration: "none", background: ph.chipBg, color: ph.chipInk, fontWeight: "800", fontSize: "15px", padding: "8px 14px", borderRadius: "10px", whiteSpace: "nowrap", animation: `nkFloat 3s ease-in-out ${ph.delay}s infinite`}}>{ph.price}</a>
</div>
<div style={{position: "relative", display: "flex", flexDirection: "column", gap: "8px", marginTop: "14px"}}>
<div className={"nk-strack"} aria-hidden={"true"} style={{display: "none", position: "absolute", left: "25px", top: "28px", bottom: "28px", width: "4px", backgroundImage: `repeating-linear-gradient(180deg, ${ph.track} 0 8px, transparent 8px 14px)`, backgroundSize: "4px 28px", animation: "nkFlow .9s linear infinite"}}></div>
{(ph.stations || []).map((st, st__i) => <React.Fragment key={st__i}>
<div className={"nk-srow"} style={{position: "relative", minHeight: "46px", display: "flex", alignItems: "center"}}>
<span className={"nk-spill"} aria-hidden={"true"} style={{position: "absolute", left: "-82px", top: "50%", marginTop: "-15px", width: "64px", display: "flex", justifyContent: "center"}}>
<span style={{height: "30px", minWidth: "50px", padding: "0 9px", boxSizing: "border-box", borderRadius: "999px", background: "#FFFFFF", color: "#0E2350", border: `3px solid ${ph.pill}`, fontSize: "12.5px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap", animation: `nkStation 9s ease-out ${st.delay}s infinite`}}>{st.m}</span>
</span>
<div style={{minWidth: "0", background: ph.rowBg, border: `1px solid ${ph.rowBorder}`, borderRadius: "12px", padding: "8px 14px", flex: "1 1 auto"}}>
<p style={{fontSize: "15px", fontWeight: "800", lineHeight: "1.3"}}>{st.title}</p>
<p style={{fontSize: "13px", color: ph.sub, lineHeight: "1.4", marginTop: "1px"}}>{st.sub}</p>
</div>
</div>
</React.Fragment>)}
</div>
</div>
</React.Fragment>)}
</div>
</div>


<div id={"why"} style={{marginTop: "72px", scrollMarginTop: "90px"}}>
<div className={"nk-whyband"} style={{display: "flex", flexWrap: "wrap", gap: "36px", alignItems: "center", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderRadius: "26px", padding: "40px 44px", boxShadow: "0 18px 40px rgba(14,35,80,0.07)"}}>
<div style={{flex: "1 1 300px", maxWidth: "380px", minWidth: "0"}}>
<p style={{fontSize: "clamp(20px, 2.2vw, 28px)", fontWeight: "800", letterSpacing: "0.06em", color: v.t.primary}}>WHY KOHLI?</p>
<h2 style={{fontFamily: "Anton, Impact, sans-serif", fontWeight: "400", fontSize: "clamp(42px, 5vw, 66px)", lineHeight: "1", textTransform: "uppercase", marginTop: "8px"}}>5 reasons<br /><span style={{color: v.t.primary}}>to choose us</span></h2>
</div>
<div className={"nk-fgrid"} style={{flex: "2 1 520px", minWidth: "0", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px"}}>
{(v.why || []).map((w, w__i) => <React.Fragment key={w__i}>
<div className={`nk-fitem ${w.on}`} onClick={w.pick}><span className={"nk-fck"} aria-hidden={"true"}>✓</span><div style={{minWidth: "0"}}><p className={"nk-ft"}>{w.title}</p><p className={"nk-fx"}>{w.text}</p></div></div>
</React.Fragment>)}
</div>
</div>
</div>


<div id={"guarantee"} className={"nk-gwrap"} style={{marginTop: "56px", scrollMarginTop: "90px", containerType: "inline-size"}}><div className={"g5"}><div className={"g5seal"}><svg viewBox={"0 0 200 200"} className={"g5spin"} aria-hidden={"true"}><defs><path id={"g5phome"} d={"M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0"} /></defs>
 <text><textPath href={"#g5phome"} startOffset={"0"}>100% GUARANTEED · 8 MONTHS · TEF-TCF CANADA ·</textPath></text></svg>
 <div className={"g5core"}><span className={"g5n"}>8</span><span className={"g5m"}>MONTHS</span></div></div>
 <div className={"g5txt"}><p className={"g5eye"}>OUR PROMISE</p><h3 className={"g5h"}>100% guaranteed result <em>in 8 months</em></h3><p className={"g5sub"}>Three phases, one goal: clearing your TEF-TCF Canada exam.</p>
 <div className={"g5box"}><p className={"g5warn"}><svg width={"16"} height={"16"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"2.2"} strokeLinecap={"round"} strokeLinejoin={"round"} aria-hidden={"true"}><path d={"M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"} /><path d={"M12 9v4M12 17h.01"} /></svg> VERY IMPORTANT · READ BEFORE YOU ENROLL</p><p className={"g5lead"}>Please enroll only if you can commit to the following:</p><ul className={"g5i"}><li><span className={"g5i-m"}><svg width={"16"} height={"16"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"3"} strokeLinecap={"round"} strokeLinejoin={"round"} aria-hidden={"true"}><path d={"M20 6 9 17l-5-5"} /></svg></span><span>Turn on your video during every lecture.</span></li><li><span className={"g5i-m"}><svg width={"16"} height={"16"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"3"} strokeLinecap={"round"} strokeLinejoin={"round"} aria-hidden={"true"}><path d={"M20 6 9 17l-5-5"} /></svg></span><span>Finish your homework before joining the class.</span></li><li><span className={"g5i-m"}><svg width={"16"} height={"16"} viewBox={"0 0 24 24"} fill={"none"} stroke={"currentColor"} strokeWidth={"3"} strokeLinecap={"round"} strokeLinejoin={"round"} aria-hidden={"true"}><path d={"M20 6 9 17l-5-5"} /></svg></span><span>Complete your self-practice exercises.</span></li></ul></div><a className={"gbtn g5b"} href={v.startHref} onClick={v.spa}>Start your 8-month journey</a></div></div>
</div>


<div id={"results"} style={{marginTop: "72px", scrollMarginTop: "90px"}}>
<div style={{textAlign: "center", maxWidth: "760px", margin: "0 auto"}}>
<span style={{fontSize: "13px", fontWeight: "800", letterSpacing: "0.16em", color: v.t.primary}}>OUR ACHIEVEMENTS</span>
<h2 style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(24px, 2.6vw, 34px)", lineHeight: "1.15", marginTop: "4px"}}>Real TEF Canada results from <span style={{color: v.t.primary}}>our students</span></h2>
</div>
</div>
</div>
</section>


<section aria-label={"Student results"} className={"nk-marq"} style={{position: "relative", overflow: "hidden", padding: "26px 0 70px", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)", maskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)"}}>
<div className={"nk-track"} style={{display: "flex", gap: "22px", width: "max-content", padding: "0 11px", animation: "nkMarq 45s linear infinite reverse"}}>
{(v.results || []).map((r, r__i) => <React.Fragment key={r__i}>
<div className={"nk-res"} style={{flex: "0 0 auto", width: "270px", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderRadius: "16px", padding: "8px", boxShadow: "0 10px 24px rgba(14,35,80,0.08)"}}>
<img src={"/images/tef-result.png"} alt={r.alt} loading={"lazy"} style={{display: "block", width: "100%", height: "auto", borderRadius: "10px"}} />
</div>
</React.Fragment>)}
</div>
</section>


<section id={"free"} style={{padding: "10px 24px 70px", scrollMarginTop: "90px"}}>
<div style={{maxWidth: "1240px", margin: "0 auto"}}>
<div style={{textAlign: "center", maxWidth: "760px", margin: "0 auto"}}>
<span style={{fontSize: "13px", fontWeight: "800", letterSpacing: "0.16em", color: v.t.primary}}>FREE LESSONS</span>
<h2 style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(24px, 2.6vw, 34px)", lineHeight: "1.15", marginTop: "4px"}}>Learn with Kohli <span style={{color: v.t.primary}}>for free</span></h2>
<p style={{color: v.t.muted, fontSize: "15px", marginTop: "6px"}}>Watch real TEF-TCF Canada practice on YouTube and follow along on Instagram.</p>
</div>
<div style={{display: "flex", flexWrap: "wrap", gap: "18px", marginTop: "26px", alignItems: "stretch"}}>
<div style={{flex: "2 1 560px", minWidth: "0", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderTop: "4px solid #FF0000", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "18px", boxShadow: "0 14px 30px rgba(14,35,80,0.06)"}}>
<div className={"nk-free-head"} style={{display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px"}}>
<div style={{display: "flex", alignItems: "center", gap: "12px"}}><svg aria-hidden={"true"} width={"44"} height={"32"} viewBox={"0 0 22 16"}><rect width={"22"} height={"16"} rx={"4"} fill={"#FF0000"}></rect><path d={"M9 4.5l6 3.5-6 3.5z"} fill={"#FFFFFF"}></path></svg><div><p style={{fontWeight: "800", fontSize: "19px"}}>YouTube</p><p style={{color: v.t.muted, fontSize: "14px"}}>@frenchwithkohli</p></div></div>
<a className={"nk-btn nk-sub"} href={"https://www.youtube.com/@frenchwithkohli?sub_confirmation=1"} target={"_blank"} rel={"noopener"} style={{background: "#CC0000", color: "#FFFFFF", textDecoration: "none", fontWeight: "800", fontSize: "15px", padding: "11px 20px", borderRadius: "10px"}}>Subscribe</a>
</div>
<div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "18px"}}>
<a className={"nk-vid"} href={"https://www.youtube.com/watch?v=YcghLPEbEPg"} target={"_blank"} rel={"noopener"} style={{textDecoration: "none", color: v.t.ink, display: "flex", flexDirection: "column", gap: "10px", minWidth: "0"}}>
<span style={{position: "relative", display: "block", borderRadius: "14px", overflow: "hidden", border: `1px solid ${v.t.border}`}}><img src={"/images/yt-zero-to-clb7.jpg"} alt={""} style={{display: "block", width: "100%", aspectRatio: "16 / 9", objectFit: "cover"}} /><span aria-hidden={"true"} className={"nk-play"} style={{position: "absolute", left: "50%", top: "50%", width: "58px", height: "40px", margin: "-20px 0 0 -29px", borderRadius: "12px", background: "#FF0000", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 20px rgba(0,0,0,0.35)"}}><svg width={"18"} height={"18"} viewBox={"0 0 24 24"} fill={"#FFFFFF"}><path d={"M8 5v14l11-7z"}></path></svg></span></span>
<span style={{fontWeight: "700", fontSize: "15px", lineHeight: "1.35"}}>How I Cleared TEF Canada in 11 Months | My Full Journey from Zero to CLB 7</span>
</a>
<a className={"nk-vid"} href={"https://www.youtube.com/watch?v=VsjxPpVQ3ks"} target={"_blank"} rel={"noopener"} style={{textDecoration: "none", color: v.t.ink, display: "flex", flexDirection: "column", gap: "10px", minWidth: "0"}}>
<span style={{position: "relative", display: "block", borderRadius: "14px", overflow: "hidden", border: `1px solid ${v.t.border}`}}><img src={"/images/yt-speaking-sec-b.jpg"} alt={""} style={{display: "block", width: "100%", aspectRatio: "16 / 9", objectFit: "cover"}} /><span aria-hidden={"true"} className={"nk-play"} style={{position: "absolute", left: "50%", top: "50%", width: "58px", height: "40px", margin: "-20px 0 0 -29px", borderRadius: "12px", background: "#FF0000", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 20px rgba(0,0,0,0.35)"}}><svg width={"18"} height={"18"} viewBox={"0 0 24 24"} fill={"#FFFFFF"}><path d={"M8 5v14l11-7z"}></path></svg></span></span>
<span style={{fontWeight: "700", fontSize: "15px", lineHeight: "1.35"}}>TEF Canada Speaking Section B | CLB 7+ Student Mock | Bénévole</span>
</a>
</div>
</div>
<div style={{flex: "1 1 320px", minWidth: "0", background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderTop: "4px solid #E1306C", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 14px 30px rgba(14,35,80,0.06)"}}>
<div style={{display: "flex", alignItems: "center", gap: "12px"}}><span style={{width: "44px", height: "44px", borderRadius: "12px", background: "linear-gradient(135deg, #F58529, #DD2A7B 50%, #8134AF)", display: "flex", alignItems: "center", justifyContent: "center"}}><svg aria-hidden={"true"} width={"24"} height={"24"} viewBox={"0 0 24 24"} fill={"none"} stroke={"#FFFFFF"} strokeWidth={"2"}><rect x={"3"} y={"3"} width={"18"} height={"18"} rx={"5"}></rect><circle cx={"12"} cy={"12"} r={"4"}></circle><circle cx={"17.5"} cy={"6.5"} r={"1"} fill={"#FFFFFF"}></circle></svg></span><div><p style={{fontWeight: "800", fontSize: "19px"}}>Instagram</p><p style={{color: v.t.muted, fontSize: "14px"}}>@french_with_kohli</p></div></div>
<div style={{display: "flex", alignItems: "center", gap: "14px", background: v.t.bg, borderRadius: "16px", padding: "14px"}}>
<span style={{flex: "0 0 auto", width: "66px", height: "66px", borderRadius: "50%", overflow: "hidden", background: v.t.dark, boxShadow: "0 0 0 3px #E1306C"}}><img src={"/images/instagram-profile.jpg"} alt={"Vaibhav Kohli on Instagram"} style={{display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 40%"}} /></span>
<div style={{minWidth: "0"}}><p style={{fontWeight: "800"}}>Vaibhav Kohli</p><p style={{color: v.t.muted, fontSize: "14px"}}>French with Kohli · TEF-TCF Canada</p></div>
</div>
<p style={{color: v.t.body2}}>French tips, TEF-TCF Canada practice and student results. Follow along between classes.</p>
<a className={"nk-btn"} href={"https://www.instagram.com/french_with_kohli/"} target={"_blank"} rel={"noopener"} style={{marginTop: "auto", background: "linear-gradient(90deg, #F58529, #DD2A7B 55%, #8134AF)", color: "#FFFFFF", textDecoration: "none", fontWeight: "800", padding: "13px 20px", borderRadius: "10px", textAlign: "center"}}>Follow on Instagram</a>
</div>
</div>
</div>
</section>


<section id={"faq"} style={{padding: "10px 24px 70px", scrollMarginTop: "90px"}}>
<div style={{maxWidth: "1240px", margin: "0 auto"}}>
<div style={{textAlign: "center", maxWidth: "760px", margin: "0 auto"}}>
<span style={{fontSize: "13px", fontWeight: "800", letterSpacing: "0.16em", color: v.t.primary}}>FAQ</span>
<h2 style={{fontWeight: "800", letterSpacing: "-0.03em", fontSize: "clamp(24px, 2.6vw, 34px)", lineHeight: "1.15", marginTop: "4px"}}>Questions before you <span style={{color: v.t.primary}}>enroll</span></h2>
</div>
<div style={{display: "flex", flexDirection: "column", gap: "10px", marginTop: "24px"}}>
{(v.faqs || []).map((q, q__i) => <React.Fragment key={q__i}>
<details className={"nk-faq"} style={{background: "#FFFFFF", border: `1px solid ${v.t.border}`, borderRadius: "16px", padding: "16px 22px"}}><summary style={{fontWeight: "800", fontSize: "17px", cursor: "pointer"}}>{q.q}</summary><p style={{color: v.t.body2, marginTop: "10px", lineHeight: "1.6"}}>{q.a}</p></details>
</React.Fragment>)}
</div>
</div>
</section>


<section id={"contact"} style={{background: "linear-gradient(135deg, #1C2D55, #0E2350)", color: "#FFFFFF", padding: "70px 24px", scrollMarginTop: "70px"}}>
<div style={{maxWidth: "1240px", margin: "0 auto", display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "flex-start"}}>
<div style={{flex: "1 1 380px", minWidth: "0"}}>
<span style={{fontSize: "13px", fontWeight: "800", letterSpacing: "0.16em", color: "#A9C8F5"}}>CONTACT US</span>
<h2 style={{fontFamily: "Anton, Impact, sans-serif", fontWeight: "400", textTransform: "uppercase", fontSize: "clamp(32px, 3.6vw, 48px)", lineHeight: "1.05", marginTop: "8px"}}>Talk to our team</h2>
<p style={{fontSize: "16px", color: "#DBDEE5", marginTop: "10px", maxWidth: "460px"}}>Not sure which phase fits your level? Send us your details and our team will reach out on WhatsApp.</p>
<div style={{display: "flex", flexDirection: "column", gap: "10px", marginTop: "22px", fontWeight: "700"}}>
{v.waShow ? <><a href={v.waHref} target={"_blank"} rel={"noopener noreferrer"} style={{display: "flex", gap: "10px", alignItems: "center", minHeight: "44px", color: "#FFFFFF", textDecoration: "none"}}><span style={{width: "34px", height: "34px", borderRadius: "10px", background: "rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center"}}>✆</span>WhatsApp: {v.waText}</a></> : null}
{v.mailShow ? <><a href={v.mailHref} style={{display: "flex", gap: "10px", alignItems: "center", minHeight: "44px", color: "#FFFFFF", textDecoration: "none"}}><span style={{width: "34px", height: "34px", borderRadius: "10px", background: "rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center"}}>✉</span>Email: {v.mailText}</a></> : null}
</div>
</div>
<form onSubmit={v.sendContact} noValidate={""} style={{flex: "1 1 460px", minWidth: "0", background: "#FFFFFF", color: v.t.ink, borderRadius: "22px", padding: "28px", display: "flex", flexDirection: "column", gap: "14px", boxShadow: "0 24px 50px rgba(0,0,0,0.25)"}}>
<div style={{display: v.sentShow, flexDirection: "column", gap: "12px", padding: "20px 0"}}>
<span aria-hidden={"true"} style={{width: "54px", height: "54px", borderRadius: "50%", background: "#1F8A4C", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "26px", fontWeight: "800"}}>✓</span>
<h3 style={{fontSize: "26px", fontWeight: "800"}}>Thank you! We've received your message.</h3>
<p style={{color: v.t.body2}}>Our team will contact you on WhatsApp shortly.</p>
<button type={"button"} onClick={v.resetContact} style={{alignSelf: "flex-start", background: "transparent", color: v.t.ink, border: `1px solid ${v.t.border}`, fontWeight: "700", padding: "11px 16px", borderRadius: "10px", cursor: "pointer"}}>Send another message</button>
</div>
<div style={{display: v.formShow, flexDirection: "column", gap: "14px"}}>
<div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px"}}>
<label style={{display: "flex", flexDirection: "column", gap: "6px", fontWeight: "700", fontSize: "14px"}}>Full name<input type={"text"} name={"full_name"} autoComplete={"name"} style={{font: "inherit", fontWeight: "500", fontSize: "15px", padding: "12px 14px", border: `1px solid ${v.t.border}`, borderRadius: "10px", background: v.t.bg}} /></label>
<label style={{display: "flex", flexDirection: "column", gap: "6px", fontWeight: "700", fontSize: "14px"}}>WhatsApp number<input type={"tel"} name={"whatsapp"} autoComplete={"tel"} style={{font: "inherit", fontWeight: "500", fontSize: "15px", padding: "12px 14px", border: `1px solid ${v.t.border}`, borderRadius: "10px", background: v.t.bg}} /></label>
</div>
<label style={{display: "flex", flexDirection: "column", gap: "6px", fontWeight: "700", fontSize: "14px"}}>Email<input type={"email"} name={"email"} autoComplete={"email"} style={{font: "inherit", fontWeight: "500", fontSize: "15px", padding: "12px 14px", border: `1px solid ${v.t.border}`, borderRadius: "10px", background: v.t.bg}} /></label>
<label style={{display: "flex", flexDirection: "column", gap: "6px", fontWeight: "700", fontSize: "14px"}}>I'm interested in<select name={"interest"} style={{font: "inherit", fontWeight: "500", fontSize: "15px", padding: "12px 14px", border: `1px solid ${v.t.border}`, borderRadius: "10px", background: v.t.bg}}>{(v.interestOptions || []).map((o, o__i) => <React.Fragment key={o__i}><option>{o}</option></React.Fragment>)}</select></label>
<label style={{display: "flex", flexDirection: "column", gap: "6px", fontWeight: "700", fontSize: "14px"}}>Message<textarea name={"message"} maxLength={"4000"} rows={"3"} placeholder={"Your current level, questions…"} style={{font: "inherit", fontWeight: "500", fontSize: "15px", padding: "12px 14px", border: `1px solid ${v.t.border}`, borderRadius: "10px", background: v.t.bg, resize: "vertical"}}></textarea></label>
{v.contactErrShow ? <><p role={"alert"} style={{color: "#A81E2C", background: "#FBEAEB", borderRadius: "10px", padding: "10px 12px", fontWeight: "700", fontSize: "14px"}}>{v.contactErr}</p></> : null}<button type={"submit"} disabled={v.contactBusy} style={{background: v.t.primary, color: "#FFFFFF", border: "0", fontWeight: "800", fontSize: "16px", padding: "15px", borderRadius: "12px", cursor: "pointer"}}>{v.contactLabel}</button>
</div>
</form>
</div>
</section>

<footer style={{marginTop: "0", borderTop: `1px solid ${v.t.border}`, padding: "22px 24px", textAlign: "center", fontSize: "13px", color: v.t.muted}}>© 2026 frenchwithkohli.com</footer>

</div>
  );
}
