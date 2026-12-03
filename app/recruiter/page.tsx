import type { Metadata } from 'next';
import QuickContent from '@/components/v2/QuickContent';
import CareerTimeline from '@/components/v2/CareerTimeline';

export const metadata: Metadata = {
  title: 'Recruiter view',
  description: 'Mustafa Alhallaq at a glance: summary, education, experience, projects, skills, awards, CV and contact.',
  alternates: { canonical: '/recruiter/' },
};

export default function Recruiter() {
  return (
    <div className="wrap max-w-[1100px] py-14 sm:py-20">
      <p className="mono m-0 text-muted">Recruiter view · the same verified content as the rest of the site</p>
      <div className="qv mt-6"><QuickContent headingLevel={1} /></div>
      <section aria-labelledby="rtl" className="mt-14"><h2 id="rtl" className="h-sub">Timeline</h2><div className="mt-4"><CareerTimeline compact /></div></section>
    </div>
  );
}
