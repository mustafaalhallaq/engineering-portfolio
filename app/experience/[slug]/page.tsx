import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getExperiencePages } from '@/lib/content';
import ExperienceView from '@/components/ExperienceView';

/** Roles that have their own top-level route are left out here to avoid duplicate pages. */
const OWN_ROUTE = ['khutwa'];

export function generateStaticParams() {
  return getExperiencePages().filter((e) => !OWN_ROUTE.includes(e.slug)).map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = getExperiencePages().find((x) => x.slug === slug);
  if (!e) return {};
  return { title: `${e.organisation}`, description: `${e.title}, ${e.period}. ${e.lead}`, alternates: { canonical: `/experience/${e.slug}/` } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = getExperiencePages().find((x) => x.slug === slug);
  if (!e || OWN_ROUTE.includes(slug)) notFound();
  return <ExperienceView e={e} eyebrow={e.kind === 'professional' ? 'Professional experience' : e.kind === 'venture' ? 'Entrepreneurship' : 'Team'} />;
}
