import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './v2.css';
import Cursor from '@/components/v2/Cursor';
import SmoothScroll from '@/components/v2/SmoothScroll';
import SheetTransition, { type SheetEntry } from '@/components/v2/SheetTransition';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { site, getProjects } from '@/lib/content';
import { IS_PUBLIC, METADATA_BASE } from '@/lib/site-url';

export const metadata: Metadata = {
  metadataBase: METADATA_BASE,
  title: { default: `${site.name}, mechanical engineering portfolio`, template: `%s | ${site.name}` },
  description: 'Engineering portfolio of Mustafa Alhallaq, mechanical engineering student at Al Hussein Technical University: CFD and FEA of a morphing UAV wing, robotic-arm design, machine design and additive manufacturing.',
  authors: [{ name: site.name }],
  openGraph: { type: 'website', siteName: site.name, locale: 'en_GB' },
  twitter: { card: 'summary_large_image' },
  // Previews built without a real address are kept out of search engines.
  robots: IS_PUBLIC ? { index: true, follow: true } : { index: false, follow: false },
};

// Self-hosted, preloaded, with a metric-matched fallback so text does not shift when the font arrives.
const archivo = localFont({
  src: './fonts/archivo-latin-standard.woff2', variable: '--font-archivo', weight: '100 900', style: 'normal',
  display: 'swap', declarations: [{ prop: 'font-stretch', value: '62% 125%' }], adjustFontFallback: 'Arial',
});
const plex = localFont({
  src: [{ path: './fonts/plex-mono-400.woff2', weight: '400' }, { path: './fonts/plex-mono-500.woff2', weight: '500' }],
  variable: '--font-plex', display: 'swap', adjustFontFallback: false,
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ebe7de' },
    { media: '(prefers-color-scheme: dark)', color: '#111214' },
  ],
};

// Applies a saved theme before paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

// Environment pages get the sheet transition; the title block shows their own kicker and name.
const sheets: SheetEntry[] = [
  ...getProjects().filter((p) => p.environment).map((p) => {
    const [no, kind] = (p.environment!.kicker ?? `Environment ${p.number}`).split(' · ');
    return { path: `/projects/${p.slug}/`, no, kind: kind ?? p.categories[0] ?? '', title: p.shortTitle, scene: p.environment!.scene };
  }),
  { path: '/experience/epsilon/', no: 'Environment 06', kind: 'Building engineering and BIM', title: 'Epsilon Engineers & Architects', scene: 'bim' },
  { path: '/khutwa/', no: 'Environment 07', kind: 'Entrepreneurship and technology', title: 'Khutwa' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${archivo.variable} ${plex.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <Cursor />
        <SmoothScroll />
        <SheetTransition entries={sheets} />
      </body>
    </html>
  );
}
