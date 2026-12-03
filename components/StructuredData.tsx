import { documented, profile, site } from '@/lib/content';
import { METADATA_BASE } from '@/lib/site-url';

/**
 * schema.org data for the home page: the person, the university, current roles and the
 * certificates that have an original document on the site. Only facts already published
 * on the site; nothing is added for search engines alone.
 */
export default function StructuredData() {
  const base = METADATA_BASE.href.replace(/\/$/, '');
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person', '@id': `${base}/#person`, name: site.name, url: `${base}/`,
        jobTitle: 'Mechanical engineering student', email: `mailto:${site.email}`, sameAs: [site.linkedin],
        address: { '@type': 'PostalAddress', addressLocality: 'Amman', addressCountry: 'JO' },
        alumniOf: profile.education.map((e) => ({ '@type': 'CollegeOrUniversity', name: e.institution })),
        knowsAbout: ['Aerodynamics', 'Computational fluid dynamics', 'Finite element analysis', 'Mechanical design', 'Robotics', 'Additive manufacturing', 'Building services engineering'],
        hasCredential: documented.filter((c) => c.kind === 'certificate').map((c) => ({
          '@type': 'EducationalOccupationalCredential', name: c.title, credentialCategory: c.documentTitle ?? 'certificate',
          recognizedBy: { '@type': 'Organization', name: c.issuer }, dateCreated: c.issued, url: `${base}${c.document!.pdf}`,
        })),
      },
      { '@type': 'WebSite', '@id': `${base}/#site`, name: `${site.name}, engineering portfolio`, url: `${base}/`, inLanguage: 'en-GB', author: { '@id': `${base}/#person` } },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
