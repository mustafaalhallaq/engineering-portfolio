'use client';
/**
 * Certificate viewer. A modal dialog that renders the original PDF with PDF.js (loaded only
 * when a visitor opens a document), with page navigation, zoom, full screen, download and the
 * browser's own viewer as a fallback. Keyboard: Escape closes, arrow keys change page, + and -
 * zoom, 0 fits the page. If PDF.js cannot run, the PDF opens in the browser's viewer instead.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { withBase } from '@/lib/media';

export interface ViewerDoc { title: string; issuer: string; pdf: string; pages: number; redacted?: boolean }

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => Promise<void> };
type PdfPage = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void } };

let lib: Promise<{ getDocument: (src: string) => { promise: Promise<PdfDoc> } }> | null = null;
function pdfjs() {
  if (!lib) lib = import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = withBase('/vendor/pdfjs/pdf.worker.min.mjs');
    return m as unknown as { getDocument: (src: string) => { promise: Promise<PdfDoc> } };
  });
  return lib;
}

export default function PdfViewer({ doc, onClose }: { doc: ViewerDoc | null; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(0); // 0 = fit
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [shownZoom, setShownZoom] = useState(100);

  // open and close the native dialog (focus is trapped and restored by the browser)
  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (doc && !d.open) { d.showModal(); setPage(1); setZoom(0); setState('loading'); }
    if (!doc && d.open) d.close();
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    let alive = true, loaded: PdfDoc | null = null;
    pdfjs().then((m) => m.getDocument(withBase(doc.pdf)).promise).then((p) => { loaded = p; if (alive) { setPdf(p); setState('ready'); } else p.destroy(); })
      .catch(() => alive && setState('failed'));
    return () => {
      alive = false; setPdf(null); loaded?.destroy();
      // release the canvas backing store as soon as the viewer closes
      const c = canvas.current; if (c) { c.width = 0; c.height = 0; }
    };
  }, [doc]);

  // one render at a time: a second render into the same canvas corrupts its transform
  const task = useRef<{ promise: Promise<void>; cancel: () => void } | null>(null);
  const seq = useRef(0);
  const render = useCallback(async () => {
    if (!pdf || !canvas.current || !stage.current) return;
    const my = ++seq.current;
    if (task.current) { task.current.cancel(); await task.current.promise.catch(() => undefined); task.current = null; }
    if (my !== seq.current) return;
    const pg = await pdf.getPage(page);
    if (my !== seq.current) return;
    const base = pg.getViewport({ scale: 1 });
    const box = stage.current.getBoundingClientRect();
    const fit = Math.min((box.width - 32) / base.width, (box.height - 32) / base.height);
    const scale = zoom === 0 ? fit : zoom;
    setShownZoom(Math.round(scale * 100));
    // cap the backing store at about 16 megapixels so a 400% zoom on a dense screen stays in memory
    const want = Math.min(window.devicePixelRatio || 1, 3);
    const dpr = Math.min(want, Math.sqrt(16e6 / (base.width * base.height * scale * scale)));
    const vp = pg.getViewport({ scale: scale * dpr });
    const c = canvas.current;
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    c.style.width = `${Math.floor(vp.width / dpr)}px`; c.style.height = `${Math.floor(vp.height / dpr)}px`;
    const ctx = c.getContext('2d')!; ctx.setTransform(1, 0, 0, 1, 0, 0);
    const t = pg.render({ canvasContext: ctx, viewport: vp });
    task.current = t;
    await t.promise.catch(() => undefined);
    if (task.current === t) task.current = null;
  }, [pdf, page, zoom]);
  useEffect(() => { render(); }, [render]);
  useEffect(() => {
    if (!doc) return;
    const ro = new ResizeObserver(() => { if (zoom === 0) render(); });
    if (stage.current) ro.observe(stage.current);
    return () => ro.disconnect();
  }, [doc, render, zoom]);

  const pages = pdf?.numPages ?? doc?.pages ?? 1;
  const step = (z: number) => setZoom(Math.min(4, Math.max(0.25, (zoom === 0 ? shownZoom / 100 : zoom) * z)));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { setPage((p) => Math.min(pages, p + 1)); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { setPage((p) => Math.max(1, p - 1)); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { step(1.25); e.preventDefault(); }
    else if (e.key === '-') { step(0.8); e.preventDefault(); }
    else if (e.key === '0') { setZoom(0); e.preventDefault(); }
  };
  // Chromium refuses full screen on a <dialog> itself ("Dialog elements are invalid"), so the frame inside it goes full screen
  const full = () => { const d = frame.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null; if (!d) return; if (document.fullscreenElement) document.exitFullscreen(); else (d.requestFullscreen?.() ?? d.webkitRequestFullscreen?.()); };
  const href = doc ? withBase(doc.pdf) : '#';
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stage.current; if (!s || e.pointerType !== 'mouse' || e.button !== 0) return;
    if (s.scrollWidth <= s.clientWidth && s.scrollHeight <= s.clientHeight) return;
    drag.current = { x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop };
    s.setPointerCapture(e.pointerId); s.dataset.grab = '1';
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stage.current, d = drag.current; if (!s || !d) return;
    s.scrollLeft = d.l - (e.clientX - d.x); s.scrollTop = d.t - (e.clientY - d.y);
  };
  const onUp = () => { drag.current = null; if (stage.current) delete stage.current.dataset.grab; };

  return (
    <dialog ref={dlg} className="pdfv" aria-labelledby="pdfv-title" onClose={onClose} onKeyDown={onKey} onClick={(e) => { if (e.target === dlg.current) onClose(); }}>
      {doc && (
        <div ref={frame} className="pdfv-frame">
          <header className="pdfv-bar">
            <div className="pdfv-name"><h2 id="pdfv-title">{doc.title}</h2><p className="mono">{doc.issuer} · {doc.redacted ? 'redacted copy' : 'original PDF'}</p></div>
            <div className="pdfv-tools" role="toolbar" aria-label="Document controls">
              {pages > 1 && <>
                <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Previous page">‹</button>
                <span className="mono" aria-live="polite">{page} / {pages}</span>
                <button type="button" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages} aria-label="Next page">›</button>
              </>}
              <button type="button" onClick={() => step(0.8)} aria-label="Zoom out">−</button>
              <button type="button" className="mono pdfv-zoom" onClick={() => setZoom(0)} aria-label={`Zoom ${shownZoom} per cent, fit to window`}>{zoom === 0 ? 'Fit' : `${shownZoom}%`}</button>
              <button type="button" onClick={() => step(1.25)} aria-label="Zoom in">+</button>
              <button type="button" onClick={full} aria-label="Full screen" className="pdfv-full">⤢</button>
              <a className="btn btn-ghost pdfv-dl" href={href} download>Download PDF</a>
              <button type="button" className="btn pdfv-close" onClick={onClose} autoFocus>Close</button>
            </div>
          </header>
          <div ref={stage} className="pdfv-stage" data-zoomed={zoom !== 0 || undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            {state === 'loading' && <p className="mono pdfv-msg">Opening the document…</p>}
            {state === 'failed' && (
              <div className="pdfv-msg">
                <p>This browser could not display the document here.</p>
                <p><a href={href} target="_blank" rel="noopener">Open the PDF in the browser&apos;s viewer</a> or <a href={href} download>download it</a>.</p>
              </div>
            )}
            <canvas ref={canvas} role="img" aria-label={`${doc.title}, ${doc.issuer}, page ${page} of ${pages}`} hidden={state !== 'ready'} />
          </div>
          <p className="pdfv-foot mono">Arrow keys change page · + and − zoom · 0 fits · Esc closes · <a href={href} target="_blank" rel="noopener">Open in the browser&apos;s viewer</a></p>
        </div>
      )}
    </dialog>
  );
}
