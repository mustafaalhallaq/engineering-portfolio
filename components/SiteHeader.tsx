import Link from 'next/link';
import ThemeToggle from './ThemeToggle';
import NavLinks from './NavLinks';
import { site } from '@/lib/content';
import { withBase } from '@/lib/media';
import QuickView from './v2/QuickView';
import QuickContent from './v2/QuickContent';

const nav = [
  { href: '/projects/', label: 'Work' },
  { href: '/experience/', label: 'Experience' },
  { href: '/certificates/', label: 'Certificates' },
  { href: '/about/', label: 'About' },
  { href: '/cv/', label: 'CV' },
];

export default function SiteHeader() {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-sm">
      <div className="wrap relative flex h-16 items-center justify-between gap-4">
        <Link href="/" className="no-underline">
          <span className="brand-name font-[580] [font-stretch:110%] tracking-[-0.01em]">{site.name}</span>
          <span className="mono ml-3 hidden text-muted xl:inline">Mechanical engineering</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1.5 sm:gap-2">
          <NavLinks items={nav} cv={withBase(site.cv)} />
          <a href={withBase(site.cv)} download className="mono hidden h-9 items-center border border-ink px-3 no-underline hover:bg-ink hover:text-paper lg:inline-flex">
            Download CV
          </a>
          <QuickView><QuickContent /></QuickView>
          <span className="hidden sm:inline-flex"><ThemeToggle /></span>
        </nav>
      </div>
    </header>
  );
}
