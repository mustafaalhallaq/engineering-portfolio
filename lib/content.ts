import fs from 'node:fs';
import path from 'node:path';
import type { Project, Site, Role, ExperiencePage } from './types';
import siteJson from '@/content/site.json';
import profileJson from '@/content/profile.json';
import credentialsJson from '@/content/credentials.json';

const PROJECT_DIR = path.join(process.cwd(), 'content', 'projects');

export const site = siteJson as Site;

export interface Education { institution: string; place: string; award: string; period: string; detail: string }
export interface Award { title: string; issuer: string; year: string }
export interface SkillGroup { group: string; items: string[] }
export interface Venture {
  name: string; title: string; period: string; oneLine: string; body: string;
  role: string[]; competition: string; confidential: string; url?: string;
}
export interface CredentialDocument { pdf: string; preview: string; width: number; height: number; pages: number; bytes: number; sha256: string; source: string; privacy: string; approved: boolean;
  /** set on a redacted copy: what was removed, shown beside the document */
  redacted?: string }
export interface Credential {
  id: string; kind: 'certificate' | 'award' | 'programme'; title: string; documentTitle?: string;
  issuer: string; issuerShort: string; issued: string; issuedText: string; category: string;
  skills: string[]; summary: string; related: { href: string; label: string; note: string }[];
  document: CredentialDocument | null; verifyUrl: string | null; verifyNote?: string;
}
/** Certificates, awards and programmes: the single source for the archive, About, Quick view and the timeline. */
export const credentials = (credentialsJson as { credentials: Credential[] }).credentials;
/** Credentials with an approved original document on the site. */
export const documented = credentials.filter((c) => c.document?.approved);
const year = (c: Credential) => (c.issued ? c.issued.slice(0, 4) : '');
export const profile = {
  ...(profileJson as unknown as { experience: Role[]; education: Education[]; exchange: string; skills: SkillGroup[]; venture: Venture }),
  /** Derived from credentials.json, so every page lists the same awards and certificates. */
  awards: credentials.map((c): Award & { id: string; hasDocument: boolean; redacted: boolean } => ({ id: c.id, title: c.title, issuer: c.issuer, year: year(c), hasDocument: !!c.document?.approved, redacted: !!c.document?.redacted })),
};

/**
 * Reads every JSON file in content/projects. Files starting with "_" are templates.
 * Drafts are left out of every build. `SHOW_DRAFTS=1` (set by the local studio's preview) includes them in dev only.
 */
const SHOW_DRAFTS = process.env.SHOW_DRAFTS === '1' && process.env.NODE_ENV !== 'production';
export function getProjects(): Project[] {
  return fs
    .readdirSync(PROJECT_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(PROJECT_DIR, f), 'utf8')) as Project)
    .filter((p) => SHOW_DRAFTS || !p.draft)
    .map((p) => ({ ...p, sections: p.sections.filter((s) => !s.requires || OPTIONAL_ASSETS.has(s.requires)) }))
    .sort((a, b) => a.order - b.order);
}

/** Optional assets present in this build: their sections appear only when the asset ships. */
const OPTIONAL_ASSETS = new Set<string>([
  ...(fs.existsSync(path.join(process.cwd(), 'public', 'models', 'july-wing-2026.glb')) ? ['july-wing'] : []),
]);

const EXPERIENCE_DIR = path.join(process.cwd(), 'content', 'experience');

/** Roles with their own page. Same rules as projects: "_" files and drafts are skipped. */
export function getExperiencePages(): ExperiencePage[] {
  if (!fs.existsSync(EXPERIENCE_DIR)) return [];
  return fs
    .readdirSync(EXPERIENCE_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(EXPERIENCE_DIR, f), 'utf8')) as ExperiencePage)
    .filter((p) => SHOW_DRAFTS || !p.draft)
    .sort((a, b) => a.order - b.order);
}

export function getProject(slug: string): Project | undefined {
  return getProjects().find((p) => p.slug === slug);
}

export function allCategories(projects: Project[]): string[] {
  const set = new Set<string>();
  projects.forEach((p) => p.categories.forEach((c) => set.add(c)));
  return [...set].sort();
}
