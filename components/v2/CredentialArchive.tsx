'use client';
import { useState } from 'react';
import Link from 'next/link';
import { withBase } from '@/lib/media';
import PdfViewer, { type ViewerDoc } from './PdfViewer';
import type { Credential } from '@/lib/content';

const kb = (b: number) => `${Math.round(b / 1024)} KB`;

/** The archive's documented credentials, each with its preview and View, Download and Verify actions. */
export default function CredentialArchive({ items }: { items: Credential[] }) {
  const [open, setOpen] = useState<ViewerDoc | null>(null);
  return (
    <>
      <ol className="cred-grid">
        {items.map((c, i) => {
          const d = c.document!;
          const view = () => setOpen({ title: c.title, issuer: c.issuer, pdf: d.pdf, pages: d.pages, redacted: !!d.redacted });
          const noun = c.kind === 'certificate' ? 'certificate' : 'document';
          return (
            <li key={c.id} id={c.id} className="cred-card">
              <button type="button" className="cred-sheet" onClick={view} aria-label={`View ${c.title} ${noun}`}>
                <picture>
                  <source media="(max-width: 699px)" srcSet={withBase(`${d.preview}-700.webp`)} />
                  <img src={withBase(`${d.preview}-1400.webp`)} alt={`${c.documentTitle ?? 'Certificate'}: ${c.title}, issued by ${c.issuer}, ${c.issuedText}`} width={d.width} height={d.height} loading={i < 2 ? 'eager' : 'lazy'} decoding="async" />
                </picture>
                <span className="cred-sheet-tag mono">{d.redacted ? 'Redacted copy' : 'Original PDF'} · {d.pages} page{d.pages > 1 ? 's' : ''} · {kb(d.bytes)}</span>
              </button>
              <div className="cred-body">
                <p className="cred-cat mono"><span>{String(i + 1).padStart(2, '0')}</span> {c.category}</p>
                <h3>{c.title}</h3>
                <dl className="cred-meta">
                  <div><dt>Issuer</dt><dd>{c.issuer}</dd></div>
                  <div><dt>{c.kind === 'certificate' ? 'Completed' : 'Dated'}</dt><dd><time dateTime={c.issued}>{c.issuedText}</time></dd></div>
                  <div><dt>Document</dt><dd>{c.documentTitle}</dd></div>
                  {c.skills.length > 0 && <div><dt>Skills</dt><dd>{c.skills.join(', ')}</dd></div>}
                </dl>
                <p className="cred-sum">{c.summary}</p>
                {d.redacted && <p className="cred-redact mono">Redacted copy. {d.redacted}</p>}
                {c.related.length > 0 && <p className="cred-rel">Related work: {c.related.map((r, k) => <span key={r.href}>{k > 0 && ', '}<Link href={r.href}>{r.label}</Link> <span className="text-muted">({r.note})</span></span>)}</p>}
                <div className="cred-actions">
                  <button type="button" className="btn" onClick={view}>View {noun}</button>
                  <a className="btn btn-ghost" href={withBase(d.pdf)} download>Download PDF</a>
                  {c.verifyUrl ? <a className="btn btn-ghost" href={c.verifyUrl} target="_blank" rel="noopener">Verify credential</a> : <span className="cred-noverify mono">{c.verifyNote ?? 'No verification link on the document'}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <PdfViewer doc={open} onClose={() => setOpen(null)} />
    </>
  );
}
