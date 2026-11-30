import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getExperiencePages } from '@/lib/content';
import ExperienceView from '@/components/ExperienceView';

export const metadata: Metadata = {
  title: 'Khutwa',
  description: 'Khutwa, a career-development start-up co-founded by Mustafa Alhallaq, who serves as Chief Financial Officer.',
  alternates: { canonical: '/khutwa/' },
};

export default function Khutwa() {
  const e = getExperiencePages().find((x) => x.slug === 'khutwa');
  if (!e) notFound();
  return <ExperienceView e={e} eyebrow="Entrepreneurship" />;
}
