import React from 'react';
import { monthLabel, pad2, todayIso } from '../lib/format.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * A month grid. `info(iso)` may return { sub, tone: 'green'|'red'|'blue'|'grey', disabled, label }.
 */
export default function MonthCalendar({ month, onMonth, selected, onSelect, info = () => ({}), minMonth }) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const total = Math.ceil((first + dim) / 7) * 7;
  const today = todayIso();
  const shift = (d) => { const x = new Date(Date.UTC(y, m - 1 + d, 1)); return `${x.getUTCFullYear()}-${pad2(x.getUTCMonth() + 1)}-01`; };
  const prevOff = minMonth && month <= minMonth;
  const cells = [];
  for (let i = 0; i < total; i++) {
    const dn = i - first + 1;
    if (dn < 1 || dn > dim) { cells.push(<span key={i} className="cal-blank" aria-hidden="true" />); continue; }
    const iso = `${y}-${pad2(m)}-${pad2(dn)}`;
    const x = info(iso) || {};
    const sel = iso === selected;
    cells.push(
      <button key={i} type="button" className={`cal-day tone-${x.tone || 'none'}${sel ? ' is-sel' : ''}${iso === today ? ' is-today' : ''}`}
        aria-pressed={sel ? 'true' : 'false'} aria-disabled={x.disabled ? 'true' : 'false'}
        aria-label={x.label || iso} onClick={() => !x.disabled && onSelect(iso)}>
        <span className="cal-num">{dn}</span>
        {x.sub ? <span className="cal-sub">{x.sub}</span> : null}
      </button>,
    );
  }
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" className="icon-btn" aria-label="Previous month" aria-disabled={prevOff ? 'true' : 'false'} onClick={() => !prevOff && onMonth(shift(-1))}>‹</button>
        <p className="cal-title">{monthLabel(month)}</p>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => onMonth(shift(1))}>›</button>
      </div>
      <div className="cal-grid cal-dow" aria-hidden="true">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
      <div className="cal-grid">{cells}</div>
    </div>
  );
}
