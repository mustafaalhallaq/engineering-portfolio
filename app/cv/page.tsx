import type { Metadata } from 'next';
import { site } from '@/lib/content';
import { withBase } from '@/lib/media';

export const metadata: Metadata = {
  title: 'CV',
  description: 'One-page CV of Mustafa Alhallaq, mechanical engineering student.',
  alternates: { canonical: '/cv/' },
};

export default function CV() {
  const href = withBase(site.cv);
  return (
    <div className="wrap pb-24 pt-14 sm:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="display text-[clamp(2.6rem,1.6rem+4vw,5rem)]">CV</h1>
          <p className="mono mt-3 text-muted">One page, A4 · revised {site.cvUpdated}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={href} download className="btn">Download PDF</a>
          <a href={href} target="_blank" rel="noopener" className="btn btn-ghost">Open in new tab</a>
        </div>
      </div>
      <div className="frame mt-10 border border-line bg-white">
        <object data={`${href}#view=FitH`} type="application/pdf" className="block h-[80vh] min-h-[560px] w-full" aria-label="CV PDF viewer">
          <div className="p-8 text-[#17181a]">
            <p>Your browser cannot show the PDF here.</p>
            <p><a href={href} download>Download the CV</a> instead.</p>
          </div>
        </object>
      </div>
    </div>
  );
}
