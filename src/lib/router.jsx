// A tiny router (history API) so the site needs no extra routing package.
import React, { createContext, useContext, useEffect, useState } from 'react';

const Ctx = createContext({ path: '/', search: '' });

export function navigate(to, { replace = false } = {}) {
  if (replace) window.history.replaceState({}, '', to);
  else window.history.pushState({}, '', to);
  window.dispatchEvent(new Event('fwk:navigate'));
  const hash = to.split('#')[1];
  if (!hash) window.scrollTo(0, 0);
}

export function RouterProvider({ children }) {
  const read = () => ({ path: window.location.pathname, search: window.location.search, hash: window.location.hash });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('popstate', on);
    window.addEventListener('fwk:navigate', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('fwk:navigate', on); };
  }, []);
  return <Ctx.Provider value={loc}>{children}</Ctx.Provider>;
}

export const useLocation = () => useContext(Ctx);
export function useQueryParam(name) {
  const { search } = useLocation();
  return new URLSearchParams(search).get(name);
}

/** Returns params when `pattern` (e.g. "/booking/:token") matches `path`, otherwise null. */
export function match(pattern, path) {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (pattern.endsWith('/*')) { if (s.length < p.length - 1) return null; }
  else if (p.length !== s.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '*') { params['*'] = s.slice(i).join('/'); break; }
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

export function Link({ to, children, onClick, ...rest }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || rest.target === '_blank') return;
        if (/^(https?:|mailto:|tel:)/.test(to)) return;
        e.preventDefault();
        const [pathPart, hash] = to.split('#');
        if (pathPart === '' || pathPart === window.location.pathname) {
          if (hash) { scrollToId(hash); window.history.replaceState({}, '', to); return; }
        }
        navigate(to);
        if (hash) setTimeout(() => scrollToId(hash), 60);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
}
