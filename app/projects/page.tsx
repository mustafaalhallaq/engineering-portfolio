import type { Metadata } from 'next';
import { allCategories, getProjects } from '@/lib/content';
import { media } from '@/lib/media';
import ProjectIndex, { type IndexItem } from '@/components/ProjectIndex';

export const metadata: Metadata = {
  title: 'Work',
  description: 'Engineering projects by Mustafa Alhallaq: aerodynamics and structures research, robotics, machine design and additive manufacturing.',
  alternates: { canonical: '/projects/' },
};

export default function ProjectsPage() {
  const projects = getProjects();
  const items: IndexItem[] = projects.map((p) => ({
    slug: p.slug, number: p.number, title: p.title, shortTitle: p.shortTitle, summary: p.summary,
    categories: p.categories, status: p.status, period: p.period,
    thumb: p.cover ? { src: media(p.cover.src).srcSet ? media(p.cover.src).src.replace('.webp', '-800.webp') : media(p.cover.src).src, alt: p.cover.alt } : undefined,
    keywords: [p.title, p.summary, p.categories.join(' '), p.tools.join(' '), p.sections.map((s) => `${s.heading} ${s.body ?? ''} ${s.lead ?? ''}`).join(' ')].join(' ').toLowerCase(),
  }));
  return (
    <div className="wrap pb-24 pt-14 sm:pt-20">
      <h1 className="display text-[clamp(2.6rem,1.6rem+4vw,5rem)]">Work</h1>
      <p className="lead mt-5 max-w-[56ch] text-ink-2">Case studies from research, team projects and coursework. Each one separates what was measured from what was calculated or simulated, and credits the people I worked with.</p>
      <div className="mt-12"><ProjectIndex items={items} categories={allCategories(projects)} /></div>
    </div>
  );
}
