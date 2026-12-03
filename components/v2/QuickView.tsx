'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';

/** Header button that opens the recruiter view as a modal dialog. Esc closes it. */
export default function QuickView({ children }: { children: React.ReactNode }) {
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current; if (!d) return;
    const onClick = (e: MouseEvent) => { if (e.target === d) d.close(); };
    d.addEventListener('click', onClick);
    const onHash = () => { if (location.hash === '#quick-view') d.showModal(); };
    onHash();
    window.addEventListener('hashchange', onHash);
    const onClose = () => { if (location.hash === '#quick-view') history.replaceState(null, '', location.pathname + location.search); };
    d.addEventListener('close', onClose);
    return () => { d.removeEventListener('click', onClick); d.removeEventListener('close', onClose); window.removeEventListener('hashchange', onHash); };
  }, []);
  return (
    <>
      <button type="button" className="qv-btn" onClick={() => dlg.current?.showModal()} aria-haspopup="dialog" data-cursor-label="Summary, CV and contact">Quick view</button>
      <dialog ref={dlg} className="qv" aria-labelledby="qv-title">
        <div className="qv-head">
          <p id="qv-title" className="mono m-0">Recruiter view · the same verified content, without the 3D</p>
          <div className="flex items-center gap-4">
            <Link href="/recruiter/" className="mono hidden sm:inline" onClick={() => dlg.current?.close()}>Open as a page</Link>
            <button type="button" className="mono border border-ink px-3 py-1" onClick={() => dlg.current?.close()} autoFocus>Close</button>
          </div>
        </div>
        <div className="qv-body">{children}</div>
      </dialog>
    </>
  );
}
