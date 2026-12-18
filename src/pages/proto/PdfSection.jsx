// The prototype's in-page PDF reader (#pdfview): title, Download PDF, zoom − / +, Close, and the pages drawn with pdf.js.
import React, { useEffect, useRef, useState } from 'react';
import { signedUrl } from '../../lib/supabase.js';

let lib = null;
async function loadPdfJs() {
  if (lib) return lib;
  const base = window.location.origin;
  const mod = await import(/* @vite-ignore */ `${base}/pdfjs/pdf.min.js`);
  mod.GlobalWorkerOptions.workerSrc = `${base}/pdfjs/pdf.worker.min.js`;
  lib = mod;
  return mod;
}

export default function PdfSection({ pdf, onClose }) {
  const box = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const [status, setStatus] = useState('Loading PDF…');
  useEffect(() => {
    let alive = true;
    setStatus('Loading PDF…'); setMsg({ text: '', ok: true });
    (async () => {
      try {
        const url = await signedUrl(pdf.path);
        const pdfjs = await loadPdfJs();
        const buf = await (await fetch(url)).arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
        if (!alive || !box.current) return;
        box.current.innerHTML = '';
        const width = Math.min(box.current.clientWidth || 800, 820);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const v1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: (width / v1.width) * Math.min(window.devicePixelRatio || 1, 2) });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
          c.className = 'pk-pdfpage';
          c.style.cssText = 'display:block;width:100%;height:auto;margin:0 auto 12px;background:#fff;border-radius:6px;box-shadow:0 2px 10px rgba(14,35,80,.12)';
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          if (!alive) return;
          box.current.appendChild(c);
        }
        setStatus('');
      } catch (e) {
        if (alive) setStatus('This PDF could not be shown here. Use Download PDF instead.');
      }
    })();
    return () => { alive = false; };
  }, [pdf.path]);
  useEffect(() => { document.getElementById('pdfview')?.scrollIntoView({ block: 'start' }); }, [pdf.path]);
  const download = async () => {
    try {
      const url = await signedUrl(pdf.path, true);
      const a = document.createElement('a'); a.href = url; a.download = pdf.file || 'french-with-kohli.pdf'; document.body.appendChild(a); a.click(); a.remove();
      setMsg({ text: `Downloaded: ${pdf.file || 'PDF'} (check your Downloads folder).`, ok: true });
    } catch (e) { setMsg({ text: 'Download failed. Please try again.', ok: false }); }
  };
  return (
    <section id="pdfview" style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 20px)', display: 'flex', flexDirection: 'column', gap: '12px', scrollMarginTop: '20px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
        <div style={{ minWidth: '0', flex: '1 1 240px' }}><p style={{ fontSize: '12px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.08em' }}>{pdf.kicker}</p><p style={{ fontWeight: '800', fontSize: '19px', overflowWrap: 'anywhere' }}>{pdf.title}</p></div>
        <div className="pk-pdfbtns" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" onClick={download} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '11px 16px', borderRadius: '12px', minHeight: '44px' }}>Download PDF</button>
          <span style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #C3CAD8', borderRadius: '12px', overflow: 'hidden' }}>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Zoom out" style={{ cursor: 'pointer', background: '#FFFFFF', border: '0', color: '#0E2350', fontWeight: '800', fontSize: '20px', width: '44px', minHeight: '42px' }}>−</button>
            <span className="pk-zoomval" style={{ minWidth: '52px', textAlign: 'center', fontWeight: '800', fontSize: '14px', color: '#415276' }}>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label="Zoom in" style={{ cursor: 'pointer', background: '#FFFFFF', border: '0', color: '#0E2350', fontWeight: '800', fontSize: '20px', width: '44px', minHeight: '42px' }}>+</button>
          </span>
          <button type="button" onClick={onClose} style={{ cursor: 'pointer', background: 'transparent', border: '1px solid #C3CAD8', color: '#0E2350', fontWeight: '800', padding: '10px 14px', borderRadius: '12px', minHeight: '44px' }}>Close</button>
        </div>
      </div>
      {msg.text ? <p style={{ fontSize: '14px', fontWeight: '700', color: msg.ok ? '#1E7A3C' : '#C92636' }}>{msg.text}</p> : null}
      <div style={{ background: '#E9EDF5', borderRadius: '12px', padding: 'clamp(8px, 2vw, 16px)', maxHeight: 'min(78vh, 1000px)', overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {status ? <p role="status" style={{ color: '#415276', fontWeight: '700', textAlign: 'center', padding: '40px 0' }}>{status}</p> : null}
        <div id="pdfpages" ref={box} style={{ width: `${zoom * 100}%`, maxWidth: `${820 * zoom}px`, margin: '0 auto', color: '#415276', fontWeight: '700', textAlign: 'center', minHeight: status ? '0' : '200px' }} />
      </div>
    </section>
  );
}
