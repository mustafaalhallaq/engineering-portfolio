import type { Project, Section } from '@/lib/types';
import { md } from '@/lib/markdown';
import { media, withBase } from '@/lib/media';
import Facts from './Facts';
import Details from './Details';
import Gallery, { type GalleryItem } from './Gallery';
import Widget from './Widget';
import ModelViewer from './ModelViewer';
import fs from 'node:fs';
import path from 'node:path';

export default function SectionBlock({ s, index, project }: { s: Section; index: number; project: Project }) {
  const num = String(index + 1).padStart(2, '0');
  const items: GalleryItem[] = (s.figures ?? []).map((f, i) => {
    const m = media(f.src);
    return { src: m.src, srcSet: m.srcSet, width: m.width, height: m.height, alt: f.alt, caption: f.caption, source: f.source, credit: f.credit, video: f.video ? withBase(`/media/${f.video}`) : undefined, num: `${index + 1}.${i + 1}` };
  });
  const models = (s.models ?? []).map((m, i) => {
    const file = path.join(process.cwd(), 'public', 'media', m.src);
    const sizeBytes = fs.existsSync(file) ? fs.statSync(file).size : undefined;
    const poster = m.poster ? media(m.poster) : undefined;
    return { ...m, src: withBase(`/media/${m.src}`), units: m.units ?? 'mm', sizeBytes, num: `${index + 1}.${i + 1}`,
      poster: poster ? { src: poster.src, width: poster.width, height: poster.height } : undefined };
  });
  const inset = s.tone === 'inset';
  return (
    <section id={s.id} aria-labelledby={`${s.id}-h`} className={`scroll-mt-24 ${inset ? 'bg-paper-2' : ''}`}>
      <div className="wrap py-14 sm:py-20">
        <div className="grid gap-x-12 gap-y-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="figure-num">{num}</div>
            <h2 id={`${s.id}-h`} className="h-section mt-2">{s.heading}</h2>
          </div>
          <div className="lg:col-span-8">
            {s.lead && <p className="lead m-0 mb-6 max-w-[56ch]">{s.lead}</p>}
            {s.body && <div className="prose" dangerouslySetInnerHTML={{ __html: md(s.body) }} />}
            {s.facts && <div className="mt-8"><Facts facts={s.facts} columns={s.facts.length === 4 ? 2 : 3} /></div>}
          </div>
        </div>
        {s.widget && <div className="mt-12"><Widget name={s.widget} project={project} chart={s.chart} /></div>}
        {models.length > 0 && <div className={`mt-12 grid gap-10 ${models.length > 1 ? 'lg:grid-cols-2' : ''}`}>{models.map((m) => <ModelViewer key={m.src} {...m} />)}</div>}
        {items.length > 0 && <div className="mt-12"><Gallery items={items} layout={s.figureLayout} /></div>}
        {s.details && <div className="lg:ml-[33.333%] lg:pl-8"><Details blocks={s.details} /></div>}
      </div>
    </section>
  );
}
