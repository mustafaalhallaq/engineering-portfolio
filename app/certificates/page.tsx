import type { Metadata } from 'next';
import Link from 'next/link';
import { credentials, documented, site } from '@/lib/content';
import { withBase } from '@/lib/media';
import CredentialArchive from '@/components/v2/CredentialArchive';

export const metadata: Metadata = {
  title: 'Certificates and achievements',
  description: 'Original certificate PDFs, awards and programmes of Mustafa Alhallaq, mechanical engineering student at Al Hussein Technical University, with the projects where each skill is used.',
  alternates: { canonical: '/certificates/' },
};

const KIND: Record<string, string> = { certificate: 'Certificate', award: 'Award', programme: 'Programme' };

export default function Certificates() {
  const listed = credentials.filter((c) => !c.document?.approved);
  return (
    <>
      <section className="cred-head border-b border-line">
        <div className="wrap py-14 sm:py-20">
          <p className="mono m-0 text-muted">Credential archive · {documented.length} documents · {credentials.length} entries</p>
          <h1 className="display mt-4 max-w-[16ch] text-[clamp(2.6rem,1.6rem+4vw,5rem)]">Certificates and achievements</h1>
          <p className="mt-5 max-w-[60ch] text-ink-2">Each certificate below is the issuer&apos;s original PDF, unchanged. The two exchange documents from Montanuniversität Leoben are redacted copies: my home address and other personal details are blacked out, and nothing else is changed. Dates are the ones printed on the document. Where a certificate supports a skill, the project where I used that skill is linked beside it.</p>
          <div className="mt-6 flex flex-wrap gap-3"><Link className="btn btn-ghost" href="/recruiter/">Recruiter view</Link><a className="btn btn-ghost" href={withBase(site.cv)} download>Download CV</a></div>
        </div>
      </section>
      <section aria-labelledby="docs-h" className="border-b border-line">
        <div className="wrap py-14">
          <h2 id="docs-h" className="h-sub">Original documents</h2>
          <CredentialArchive items={documented.map(({ document, ...c }) => ({ ...c, document: document && { ...document, source: '', privacy: '' } }))} />
        </div>
      </section>
      {listed.length > 0 && (
        <section aria-labelledby="listed-h">
          <div className="wrap grid gap-8 py-14 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 id="listed-h" className="h-sub">Also on my CV</h2>
              <p className="mt-3 text-muted">These are on my CV. Their documents are not on this site yet, so no date is shown unless I have one on file.</p>
            </div>
            <ul className="m-0 list-none border-t border-line p-0 lg:col-span-8">
              {listed.map((c) => (
                <li key={c.id} id={c.id} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[1fr_auto] sm:gap-6">
                  <div><span className="font-[560]">{c.title}</span><p className="m-0 mt-1 text-sm text-ink-2">{c.summary}{c.related[0] && <> <Link href={c.related[0].href}>{c.related[0].label}</Link>.</>}</p></div>
                  <span className="mono text-muted sm:text-right">{KIND[c.kind]} · {c.issuerShort}{c.issuedText ? `, ${c.issuedText}` : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
