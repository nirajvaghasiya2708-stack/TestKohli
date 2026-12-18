import React, { useState } from 'react';
import { signedUrl } from '../lib/supabase.js';
import { ytId } from '../lib/format.js';
import { Button } from './ui.jsx';
import PdfViewer from './PdfViewer.jsx';

/** "Open" (reads the PDF inside the page) and "Download" buttons for a private PDF. Links expire after an hour. */
export function PdfButtons({ path, label = 'Open PDF', small, title }) {
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(false);
  const [err, setErr] = useState('');
  if (!path) return null;
  const download = async () => {
    setErr(''); setBusy(true);
    try { const url = await signedUrl(path, true); const a = document.createElement('a'); a.href = url; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); }
    catch (e) { setErr('Could not download the file: ' + e.message); }
    setBusy(false);
  };
  return (
    <span className="pdf-btns">
      <Button variant="dark" size={small ? 'sm' : undefined} onClick={() => setView(true)}>{label}</Button>
      <Button variant="outline" size={small ? 'sm' : undefined} busy={busy} onClick={download}>Download</Button>
      {err ? <span className="field-error" role="alert">{err}</span> : null}
      {view ? <PdfViewer path={path} title={title || label} onClose={() => setView(false)} /> : null}
    </span>
  );
}

const canEmbed = () => { try { return /^https?:$/.test(location.protocol) && window.origin !== 'null'; } catch { return false; } };

/** YouTube video: picture first; plays inside the page on a real website, otherwise opens YouTube. */
export function YouTube({ url, title }) {
  const id = ytId(url);
  const [play, setPlay] = useState(false);
  if (!id) return <a href={url} target="_blank" rel="noopener noreferrer" className="link">Open video</a>;
  const watch = `https://www.youtube.com/watch?v=${id}`;
  if (play) {
    return (
      <div className="video">
        <div className="video-frame">
          <iframe src={`https://www.youtube.com/embed/${id}?rel=0&playsinline=1&autoplay=1&origin=${encodeURIComponent(location.origin)}`}
            title={title} referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
        <p className="muted small">Video not playing here? <a href={watch} target="_blank" rel="noopener noreferrer" className="link">Open on YouTube</a></p>
      </div>
    );
  }
  const thumb = <><img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" /><span className="play" aria-hidden="true" /></>;
  return (
    <div className="video">
      {canEmbed()
        ? <button type="button" className="video-thumb" aria-label={`Play video: ${title}`} onClick={() => setPlay(true)}>{thumb}</button>
        : <a className="video-thumb" href={watch} target="_blank" rel="noopener noreferrer" aria-label={`Play video on YouTube: ${title}`}>{thumb}</a>}
      <p className="small"><a href={watch} target="_blank" rel="noopener noreferrer" className="link">Open on YouTube</a></p>
    </div>
  );
}
