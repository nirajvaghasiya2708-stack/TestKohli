// In-page PDF reader (pdf.js, bundled in /public/pdfjs so it works without a CDN).
import React, { useEffect, useRef, useState } from 'react';
import { signedUrl } from '../lib/supabase.js';
import { Button, Modal } from './ui.jsx';

let lib = null;
async function loadPdfJs() {
  if (lib) return lib;
  const base = window.location.origin;
  const mod = await import(/* @vite-ignore */ `${base}/pdfjs/pdf.min.js`);
  mod.GlobalWorkerOptions.workerSrc = `${base}/pdfjs/pdf.worker.min.js`;
  lib = mod;
  return mod;
}

export default function PdfViewer({ path, title, onClose }) {
  const box = useRef(null);
  const [state, setState] = useState({ status: 'loading', url: '', pages: 0, err: '' });
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    let alive = true;
    (async () => {
      let url = '';
      try {
        url = await signedUrl(path);
        if (!alive) return;
        setState((s) => ({ ...s, url }));
        const pdfjs = await loadPdfJs();
        const buf = await (await fetch(url)).arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
        if (!alive || !box.current) return;
        box.current.innerHTML = '';
        const width = Math.min(box.current.clientWidth || 800, 900);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const v1 = page.getViewport({ scale: 1 });
          const scale = (width / v1.width) * Math.min(window.devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.style.width = '100%'; c.style.height = 'auto'; c.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
          c.className = 'pdf-page';
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          if (!alive || !box.current) return;
          box.current.appendChild(c);
        }
        setState({ status: 'ready', url, pages: doc.numPages, err: '' });
      } catch (e) {
        if (alive) setState({ status: url ? 'fallback' : 'error', url, pages: 0, err: e.message });
      }
    })();
    return () => { alive = false; };
  }, [path]);
  return (
    <Modal open title={title || 'PDF'} onClose={onClose} wide>
      <div className="row-between">
        <span className="muted small">{state.status === 'ready' ? `${state.pages} page${state.pages > 1 ? 's' : ''}` : state.status === 'loading' ? 'Loading PDF…' : ''}</span>
        <div className="row">
          {state.status === 'ready' ? <><Button variant="outline" size="sm" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>−</Button><Button variant="outline" size="sm" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>+</Button></> : null}
          {state.url ? <a className="btn btn-outline btn-sm" href={state.url} target="_blank" rel="noopener noreferrer">Open in new tab</a> : null}
        </div>
      </div>
      {state.status === 'error' ? <p className="field-error">Could not open the file: {state.err}</p> : null}
      {state.status === 'fallback' ? <iframe title={title} src={state.url} style={{ width: '100%', height: '70vh', border: '1px solid var(--line)', borderRadius: 12 }} /> : null}
      <div className="pdf-scroll"><div ref={box} className="pdf-pages" style={{ width: `${zoom * 100}%` }} /></div>
    </Modal>
  );
}
