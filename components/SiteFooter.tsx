import Link from 'next/link';
import { site } from '@/lib/content';

export default function SiteFooter() {
  return (
    <footer className="site-footer relative z-[1] border-t border-line bg-paper">
      <div className="wrap py-10">
        {/* Laid out like the title block of a drawing sheet */}
        <div className="grid grid-cols-2 border border-line-strong text-sm md:grid-cols-6">
          <div className="col-span-2 border-b border-line p-4 md:border-b-0 md:border-r">
            <div className="figure-num">Drawn by</div>
            <div className="mt-1 font-[560]">{site.name}</div>
            <div className="muted">{site.location} · CV revised {site.cvUpdated}</div>
          </div>
          <div className="col-span-2 border-b border-line p-4 md:border-b-0 md:border-r">
            <div className="figure-num">Email</div>
            <a href={`mailto:${site.email}`} className="mt-1 block break-all">{site.email}</a>
          </div>
          <div className="border-r border-line p-4">
            <div className="figure-num">LinkedIn</div>
            <a href={site.linkedin} rel="noopener noreferrer" target="_blank" className="mt-1 block">mustafaalhallaq</a>
          </div>
          <nav aria-label="Footer" className="p-4">
            <div className="figure-num">Sheet</div>
            <ul className="mt-1 footer-links">
              <li><Link href="/projects/">Work</Link></li>
              <li><Link href="/experience/">Experience</Link></li>
              <li><Link href="/certificates/">Certificates</Link></li>
              <li><Link href="/about/">About</Link></li>
              <li><Link href="/khutwa/">Khutwa</Link></li>
            </ul>
          </nav>
        </div>
        <p className="figure-num mt-4">Project visuals and results are based on original engineering work, team contributions and credited illustrations.</p>
      </div>
    </footer>
  );
}
