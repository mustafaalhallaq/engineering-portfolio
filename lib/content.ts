import fs from 'node:fs';
import path from 'node:path';
import type { Project, Site, Role, ExperiencePage } from './types';
import siteJson from '@/content/site.json';
import profileJson from '@/content/profile.json';

const PROJECT_DIR = path.join(process.cwd(), 'content', 'projects');

export const site = siteJson as Site;

export interface Education { institution: string; place: string; award: string; period: string; detail: string }
export interface Award { title: string; issuer: string; year: string }
export interface SkillGroup { group: string; items: string[] }
export interface Venture {
  name: string; title: string; period: string; oneLine: string; body: string;
  role: string[]; competition: string; confidential: string; url?: string;
}
export const profile = profileJson as unknown as {
  experience: Role[]; education: Education[]; exchange: string;
  awards: Award[]; skills: SkillGroup[]; venture: Venture;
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
