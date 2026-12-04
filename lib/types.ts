/**
 * Content model. Everything the visitor reads lives in /content as JSON.
 * Components only render these shapes, so a new project never needs new design work.
 */

/** How a number was obtained. Shown next to every key figure. */
export type Evidence = 'measured' | 'calculated' | 'simulated' | 'design target' | 'reported' | 'from CAD';

export interface Figure {
  /** Path under /public/media without extension, e.g. "rc-car/cad-assembly" */
  src: string;
  alt: string;
  caption: string;
  /** Original source, e.g. "Machine Design Report, p. 11, Fig. 1" */
  source?: string;
  /** Third-party material must be credited and is never presented as own work */
  credit?: string;
  /** Optional video under /public/media, e.g. "rc-car/drive-test.mp4". The image at `src` is its poster. */
  video?: string;
}

export interface Fact {
  label: string;
  value: string;
  unit?: string;
  evidence: Evidence;
  note?: string;
}

export interface Equation {
  /** KaTeX source, display mode */
  tex: string;
  note?: string;
}

export interface DetailBlock {
  title: string;
  /** Markdown subset: paragraphs, **bold**, *italic*, lists, links, $inline$ maths */
  body?: string;
  equations?: Equation[];
  table?: { head: string[]; rows: string[][]; caption?: string };
}

/** Named interactive widgets. Data comes from the project's `data` object. */
export type WidgetName =
  | 'modal-chart'
  | 'harmonic-chart'
  | 'gear-train'
  | 'shaft-loading'
  | 'before-after'
  | 'timeline'
  | 'pressure-torque'
  | 'data-chart';

/**
 * A 3D model exported from the original CAD (STL or GLB/glTF), stored under /public/media.
 * Only add models of real CAD. The viewer never generates or approximates geometry.
 */
export interface ModelRef {
  /** Path under /public/media, e.g. "rc-car/gearbox.glb" */
  src: string;
  title: string;
  caption: string;
  /** Media key of a still image shown before the model is loaded */
  poster?: string;
  /** Units used when the file was exported. Defaults to mm. */
  units?: 'mm' | 'm' | 'in';
  source?: string;
  /** Offer the file as a download as well */
  downloadable?: boolean;
}

export interface Section {
  id: string;
  heading: string;
  /** Shown only when this build includes the named optional asset (e.g. "july-wing"). */
  requires?: string;
  /** Optional short lead shown larger than the body */
  lead?: string;
  body?: string;
  facts?: Fact[];
  figures?: Figure[];
  /** 'grid' shows figures as an inspectable gallery, 'wide' as one large figure, 'pair' side by side */
  figureLayout?: 'grid' | 'wide' | 'pair' | 'strip';
  widget?: WidgetName;
  /** For the data-chart widget: the key of the chart in project.data.charts */
  chart?: string;
  /** Interactive 3D models of real CAD, shown after the text */
  models?: ModelRef[];
  details?: DetailBlock[];
  /** Visual tone for the section: default paper, 'inset' slightly darker band */
  tone?: 'default' | 'inset';
}

/** Interactive environment shown at the top of a project or role page (v2). */
export type SceneName = 'aero' | 'rover' | 'motorsport' | 'gripper' | 'engine' | 'bim';

export interface EnvironmentContent {
  scene: SceneName;
  /** e.g. "Environment 01 · Aerospace and computational engineering" */
  kicker: string;
  /** One or two sentences under the title */
  intro: string;
  /** What the 3D model is, shown as labelled notes. kind decides the mark. */
  basis: { kind: 'parametric' | 'illustrative' | 'actual'; text: string }[];
  /** Text for the numbered markers on the model, keyed by the scene's anchor ids */
  hotspots?: Record<string, { title: string; text: string; evidence?: Evidence }>;
  /** Caption and optional real result image for each camera station, keyed by station id */
  stations?: Record<string, { caption: string; figure?: string; figureCaption?: string; evidence?: Evidence; /** Markers shown at this view; all when omitted */ hotspots?: string[] }>;
  /** Media key of the still image used when 3D is unavailable */
  fallback?: string;
  /** Optional short Blender film of the page's model, played only when the visitor asks for it */
  film?: { src: string; poster: string; caption: string };
  fallbackAlt?: string;
}

export interface Person {
  name: string;
  role?: string;
}

export interface Project {
  slug: string;
  number: string;
  title: string;
  shortTitle: string;
  /** One line used on cards and in search results */
  summary: string;
  categories: string[];
  status: 'completed' | 'in development' | 'planned';
  featured: boolean;
  order: number;
  /** Visual character of the case study page */
  layout: 'flagship' | 'drawing' | 'split' | 'compact' | 'programme';
  period: string;
  context: string;
  cover?: Figure;
  /** One-sentence statement of what I personally did */
  myRole: string;
  team?: Person[];
  supervisors?: string[];
  tools: string[];
  keyFacts: Fact[];
  sections: Section[];
  limitations?: string[];
  nextSteps?: string[];
  documents?: { title: string; note: string; href?: string }[];
  related?: string[];
  /** Arbitrary data for widgets */
  data?: Record<string, unknown>;
  /** How the flagship project is presented on the home page. Falls back to summary, key facts and cover. */
  feature?: { kicker?: string; text?: string; stats?: [string, string][]; evidence?: Evidence; evidenceNote?: string; figure?: Figure };
  /** v2 interactive environment */
  environment?: EnvironmentContent;
  /** Draft projects are excluded from the build */
  draft?: boolean;
}

export interface Role {
  organisation: string;
  title: string;
  period: string;
  location?: string;
  kind: 'professional' | 'team' | 'venture';
  summary: string;
  points: string[];
  note?: string;
  link?: string;
}

/** A role with its own page, from content/experience/<slug>.json */
export interface ExperiencePage {
  slug: string;
  organisation: string;
  title: string;
  period: string;
  order: number;
  kind: 'professional' | 'team' | 'venture';
  lead: string;
  /** Label and value pairs for the summary table */
  facts: [string, string][];
  process?: { heading: string; caption: string; steps: { title: string; text: string }[] };
  sections: { id: string; heading: string; body: string }[];
  figures?: Figure[];
  confidentiality?: { heading: string; body: string; items: string[] };
  links?: { label: string; href: string }[];
  environment?: EnvironmentContent;
  draft?: boolean;
}

export interface Site {
  name: string;
  role: string;
  location: string;
  email: string;
  linkedin: string;
  cv: string;
  cvUpdated: string;
  siteUrl: string;
  intro: string;
  statement: string;
  interests: string[];
  /** Home page hero. The figure note may contain <sub> for subscripts. */
  hero: { tagline: string; cta: string; figure: { src: string; alt: string; caption: string; note?: string } };
  /** The strip of credentials under the hero */
  now: [string, string][];
}
