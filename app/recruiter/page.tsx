import type { Metadata } from 'next';
import QuickContent from '@/components/v2/QuickContent';
import CareerTimeline from '@/components/v2/CareerTimeline';
import EvidenceCentre from '@/components/v2/EvidenceCentre';

export const metadata: Metadata = {
  title: 'Recruiter view',
  description: 'Mustafa Alhallaq at a glance: summary, education, experience, projects, skills, the basis of every quoted figure, certificates, CV and contact.',
  alternates: { canonical: '/recruiter/' },
};

export default function Recruiter() {
  return (
    <div className="wrap max-w-[1100px] py-14 sm:py-20">
      <p className="mono m-0 text-muted">Recruiter view · the same content as the rest of the site, on one page</p>
      <nav className="rec-jump mt-4" aria-label="On this page">
        <a href="#summary">Summary</a><a href="#rtl">Timeline</a><a href="#evidence">Evidence centre</a>
      </nav>
      <div id="summary" className="qv mt-6"><QuickContent headingLevel={1} /></div>
      <section aria-labelledby="rtl" className="mt-14"><h2 id="rtl" className="h-sub">Timeline</h2><div className="mt-4"><CareerTimeline compact /></div></section>
      <section aria-labelledby="evidence" className="mt-14"><h2 id="evidence" className="h-sub">Evidence centre</h2><div className="mt-4"><EvidenceCentre /></div></section>
    </div>
  );
}
