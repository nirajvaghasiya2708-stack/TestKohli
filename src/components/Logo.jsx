import React from 'react';
import { Link } from '../lib/router.jsx';

export function LogoMark({ size = 44 }) {
  return (
    <span className="logo-mark" aria-hidden="true" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.59} viewBox="0 0 26 30" fill="#FFFFFF"><path d="M12 1h2v4h-2zM11 5h4l1 8h-6zM8.5 13h9v1.6h-9zM9.5 14.6h7l2 7h-11zM7 21.6h12v1.6H7zM8 23.2h10l3 6.3h-4.2q-1.2-3.4-3.8-3.4t-3.8 3.4H5z" /></svg>
    </span>
  );
}

export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo" aria-label="French with Kohli, home">
      <LogoMark />
      <span className="logo-text"><span className="logo-name">French with <b>Kohli</b></span><span className="logo-sub">TEF CANADA · TCF CANADA</span></span>
    </Link>
  );
}
