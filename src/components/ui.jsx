import React, { useEffect, useId, useRef, useState } from 'react';

export function Button({ variant = 'primary', size, busy, children, className = '', ...rest }) {
  return (
    <button type="button" className={`btn btn-${variant}${size ? ' btn-' + size : ''} ${className}`} aria-busy={busy ? 'true' : undefined} disabled={busy || rest.disabled} {...rest}>
      {busy ? <span className="spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, as = 'input', children, className = '', ...rest }) {
  const id = useId();
  const Tag = as;
  return (
    <label className={`field ${className}`} htmlFor={id}>
      <span className="field-label">{label}</span>
      {as === 'select'
        ? <select id={id} aria-invalid={error ? 'true' : undefined} {...rest}>{children}</select>
        : <Tag id={id} aria-invalid={error ? 'true' : undefined} {...rest} />}
      {hint ? <span className="field-hint">{hint}</span> : null}
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked ? 'true' : 'false'} aria-label={label} className="sw" disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}>
      <span className="sw-knob" aria-hidden="true" />
    </button>
  );
}

export function Check({ checked, onChange, children }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked ? 'true' : 'false'} className="chk" onClick={() => onChange(!checked)}>
      <span className="chk-box" aria-hidden="true" />{children}
    </button>
  );
}

export function Alert({ kind = 'info', children }) {
  if (!children) return null;
  return <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Loading({ label = 'Loading…' }) {
  return <div className="loading" role="status"><span className="spin dark" aria-hidden="true" />{label}</div>;
}

export function Empty({ title, children }) {
  return <div className="empty"><p className="empty-title">{title}</p>{children ? <p>{children}</p> : null}</div>;
}

// Page buttons for long lists. Shows nothing when everything fits on one page.
export function Pager({ page, total, size, onPage, label = 'items' }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const from = (page - 1) * size + 1; const to = Math.min(total, page * size);
  return (
    <nav className="pager" aria-label={`Pages of ${label}`}>
      <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span className="small" aria-live="polite"><b>{from}–{to}</b> of {total} {label} · page {page} of {pages}</span>
      <button type="button" className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}

export function Badge({ tone = 'blue', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Card({ title, actions, children, className = '', id }) {
  return (
    <section className={`card ${className}`} id={id}>
      {title || actions ? <div className="card-head">{title ? <h2>{title}</h2> : <span />}{actions ? <div className="card-actions">{actions}</div> : null}</div> : null}
      {children}
    </section>
  );
}

export function Modal({ open, title, onClose, children, wide }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input, select, textarea, button')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>×</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/** Two-step button for actions that delete things. */
export function ConfirmButton({ children, confirmText = 'Yes, remove', onConfirm, variant = 'danger-outline', size = 'sm' }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ask) return <Button variant={variant} size={size} onClick={() => setAsk(true)}>{children}</Button>;
  return (
    <span className="confirm">
      <Button variant="danger" size={size} busy={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setAsk(false); } }}>{confirmText}</Button>
      <Button variant="ghost" size={size} onClick={() => setAsk(false)}>Cancel</Button>
    </span>
  );
}

export function Stat({ label, value, sub }) {
  return <div className="stat"><p className="stat-label">{label}</p><p className="stat-value">{value}</p>{sub ? <p className="stat-sub">{sub}</p> : null}</div>;
}

export function useFlash() {
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (!msg || msg.kind === 'error') return undefined; const t = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(t); }, [msg]);
  return [msg, (kind, text) => setMsg(text ? { kind, text } : null)];
}
export function Flash({ msg }) { return msg ? <Alert kind={msg.kind}>{msg.text}</Alert> : null; }

/** Checkout progress: ticks for finished steps; on phones a compact progress strip. */
export function Steps({ steps, current }) {
  return (
    <div className="stepper" aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      <ol className="stepper-list">
        {steps.map((s, i) => (
          <li key={s} className={i < current ? 'is-done' : i === current ? 'is-on' : ''} aria-current={i === current ? 'step' : undefined}>
            <span className="stepper-dot" aria-hidden="true">{i < current ? '✓' : i + 1}</span><span className="stepper-label">{s}</span>
          </li>
        ))}
      </ol>
      <div className="stepper-strip" aria-hidden="true">{steps.map((s, i) => <i key={s} className={i < current ? 'is-done' : i === current ? 'is-on' : ''} />)}</div>
      <p className="stepper-now">Step {current + 1} of {steps.length} · <b>{steps[current]}</b></p>
    </div>
  );
}
