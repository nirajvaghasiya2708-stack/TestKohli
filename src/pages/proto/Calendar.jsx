// The prototype's month calendar for daily tasks (student: done dots and DONE tags; staff: task dots and EDITED/posted tags).
import React from 'react';
import { todayIso } from '../../lib/format.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad2 = (n) => String(n).padStart(2, '0');
export const dayDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const addDaysIso = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const longLabel = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });

/**
 * month: 'YYYY-MM'; sel: selected iso; tasksOn(iso) → tasks; doneOf(task) → bool (student only);
 * start / days: course range (Day 1 … Day N) or null for no range; mode 'student' | 'admin'.
 */
export default function ProtoCalendar({ month, setMonth, sel, onPick, tasksOn, doneOf, start, days, mode, months = 4 }) {
  const today = todayIso();
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daysIn = new Date(y, m, 0).getDate();
  const idxOf = (iso) => (start ? dayDiff(start, iso) : 0);
  const inRangeOf = (iso) => (!start ? true : idxOf(iso) >= 0 && idxOf(iso) < days);
  const empty = (k) => <button key={k} type="button" aria-disabled="true" tabIndex={-1} aria-label="empty" aria-pressed="false" className="pk-calday" style={{ cursor: 'default', minHeight: '58px', padding: '6px 4px', borderRadius: '12px', border: '1px solid transparent', background: 'transparent', color: '#ABB2C2', font: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', gap: '4px', opacity: 1, minWidth: '0' }}><span style={{ fontWeight: '800', fontSize: '15px', lineHeight: '1' }} /></button>;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(empty('l' + i));
  for (let d = 1; d <= daysIn; d++) {
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const inRange = inRangeOf(iso);
    const ts = inRange ? tasksOn(iso) : [];
    const isSel = iso === sel, isToday = iso === today, future = iso > today;
    const dn = mode === 'student' ? ts.filter((t) => doneOf(t)).length : 0;
    const allDone = mode === 'student' && ts.length && dn === ts.length;
    const tagOn = mode === 'admin' ? ts.length > 0 : allDone;
    const label = (start && inRange ? `Day ${idxOf(iso) + 1}, ` : '') + `${MONTHS[m - 1]} ${d}` + (mode === 'student' && inRange ? `, ${dn} of ${ts.length} done` : `, ${ts.length} task${ts.length === 1 ? '' : 's'}`);
    cells.push(
      <button key={iso} type="button" onClick={() => inRange && onPick(iso)} aria-disabled={inRange ? 'false' : 'true'} tabIndex={inRange ? 0 : -1} aria-label={label} aria-pressed={isSel ? 'true' : 'false'} className="pk-calday" data-date={iso}
        style={{ cursor: inRange ? 'pointer' : 'default', minHeight: '58px', padding: '6px 4px', borderRadius: '12px', border: isToday ? '2px solid #C92636' : isSel ? '2px solid #0E2350' : '1px solid #E2E6EE', background: isSel ? '#0E2350' : inRange ? (allDone ? '#E6F4EA' : '#FFFFFF') : '#F7F9FC', color: isSel ? '#FFFFFF' : inRange ? '#0E2350' : '#5C677E', font: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', gap: '4px', opacity: inRange ? (future && mode === 'student' ? 0.75 : 1) : 0.6, minWidth: '0' }}>
        <span style={{ fontWeight: '800', fontSize: '15px', lineHeight: '1' }}>{d}</span>
        <span style={{ display: inRange ? 'flex' : 'none', gap: '3px', flexWrap: 'wrap', justifyContent: 'center' }}>{ts.map((t, i) => <i key={i} style={{ width: '7px', height: '7px', borderRadius: '50%', background: mode === 'student' && doneOf(t) ? '#1E8E3E' : '#C3CAD8' }} />)}</span>
        <span style={{ fontSize: '10px', fontWeight: '800', color: isSel ? '#A9C8F5' : mode === 'admin' ? '#2B4C8C' : '#1E7A3C', display: tagOn ? 'block' : 'none' }}>{mode === 'admin' ? 'POSTED' : 'DONE'}</span>
      </button>,
    );
  }
  while (cells.length % 7) cells.push(empty('t' + cells.length));
  const shift = (k) => () => { const dd = new Date(y, m - 1 + k, 1); setMonth(`${dd.getFullYear()}-${pad2(dd.getMonth() + 1)}`); };
  const cm1 = start ? Math.floor(Math.max(0, idxOf(`${y}-${pad2(m)}-15`)) / 30.5) + 1 : 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <button type="button" onClick={shift(-1)} aria-label="Previous month" style={{ cursor: 'pointer', width: '44px', height: '44px', borderRadius: '12px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '20px', fontWeight: '800' }}>‹</button>
        <div style={{ textAlign: 'center', flex: '1 1 160px' }}><p style={{ fontWeight: '800', fontSize: '18px' }}>{MONTHS[m - 1]} {y}</p><p style={{ fontSize: '13px', color: '#5C677E', fontWeight: '700' }}>{start ? `Course month ${Math.min(months, cm1)} of ${months}` : 'All times Eastern (Toronto)'}</p></div>
        <button type="button" onClick={shift(1)} aria-label="Next month" style={{ cursor: 'pointer', width: '44px', height: '44px', borderRadius: '12px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '20px', fontWeight: '800' }}>›</button>
      </div>
      <div className="pk-calgrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
        {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((wd) => <span key={wd} style={{ textAlign: 'center', fontSize: '12px', fontWeight: '800', color: '#5C677E', letterSpacing: '0.04em', padding: '2px 0' }}>{wd}</span>)}
        {cells}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '12px', fontWeight: '700', color: '#5C677E' }}>
        <span style={{ display: mode === 'student' ? 'inline-flex' : 'none', alignItems: 'center', gap: '6px' }}><i style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#1E8E3E' }} />Task done</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><i style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#C3CAD8' }} />{mode === 'student' ? 'To do' : 'Task'}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><i style={{ width: '12px', height: '12px', borderRadius: '4px', border: '2px solid #C92636' }} />Today</span>
        <span style={{ display: mode === 'admin' ? 'inline-flex' : 'none', alignItems: 'center', gap: '6px', color: '#2B4C8C' }}>POSTED = tasks set for that day</span>
      </div>
    </div>
  );
}
