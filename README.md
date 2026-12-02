# Mustafa Alhallaq: engineering portfolio

## Version 2.0

Version 2.0 turns each project into an interactive engineering environment (three.js, GSAP, Lenis) while keeping every word in `content/`. See [docs/V2-ENVIRONMENTS.md](docs/V2-ENVIRONMENTS.md) for the environment format, the home chapters, adding projects and the rules for real and illustrative geometry. The header's **Quick view** and `/recruiter/` give the same verified content without any 3D.


A static portfolio site built with Next.js, TypeScript, Tailwind CSS and KaTeX. All the content
lives in `/content` as JSON, so adding or editing a project never means touching a component.
The build produces plain HTML, CSS, JavaScript and images in `/out`. It needs no server,
database or subscription to host.

Version 1.0 is published at https://mustafaalhallaq.github.io/engineering-portfolio/ (GitHub Pages,
built and deployed by `.github/workflows/pages.yml` on every push to `main`). Hosting and everyday
updates are described in `docs/HOSTING.md`.

## Requirements

- Node.js 20 or newer (tested with Node 22)
- About 400 MB of disk space for `node_modules`

## Install and run

```bash
npm install
npm run dev          # http://localhost:3000, reloads as you edit
```

## Build and preview the real site

```bash
npm run check        # content checks: images, models, alt text, evidence labels, links, em dashes
npm run build        # writes the static site to /out (a private preview until the address is set)
npm start            # serves /out at http://localhost:3000
npm run release      # strict checks (fails without a real address), then build: use this to publish
```

`npm run typecheck` runs the TypeScript compiler without building.

## Editing content

There are two ways to edit content, and both change the same JSON files.

1. **Portfolio Studio (recommended):** run `npm run studio` and open http://localhost:4321.
   You can reorder projects, mark them featured or draft, change their status, edit any
   project or the site text, upload images and videos (converted to WebP automatically),
   add documents and CAD downloads, replace the CV, run the content checks, and open a
   preview that includes drafts. The studio only runs on your computer and only accepts
   requests from it. It is not part of the build, so visitors can never reach it.
   Each save keeps the previous file in `private/backups/`.
2. **By hand:** edit the files in `/content`, add images with
   `npm run media -- path/to/image.png project-slug/figure-name`, then run `npm run check`.

See `docs/ADDING-PROJECTS.md` for the content format and a walkthrough.

## Project layout

```
app/                 pages (home, projects, experience, Epsilon, Khutwa, about, CV, 404, sitemap, robots)
components/          layout, gallery, 3D model viewer, facts, expandable calculations, widgets/
content/site.json    name, intro, contact, CV path, site URL
content/profile.json experience, education, awards, skills, Khutwa
content/projects/    one JSON file per project; _template.json is the starting point
content/experience/  one JSON file per role with its own page (epsilon.json, khutwa.json)
lib/                 content loading, media helper, Markdown and KaTeX rendering, types
public/media/        optimised figures (WebP) and manifest.json with their sizes
public/documents/    the downloadable CV
scripts/             studio, media optimiser, content checks, figure extraction (one-off)
docs/                project guide, maintenance guide and the pre-publishing review
private/             never published or committed: source register, backups, unused media
```

## Deploying

The live set-up (GitHub Pages, deployed by GitHub Actions) is in `docs/HOSTING.md`. The notes below
cover other hosts.

The site is a folder of static files, so any static host works. Set the public address first,
in one place: `siteUrl` in `content/site.json` (for example `"https://www.mustafaalhallaq.com"`),
or the `SITE_URL` environment variable on the host. That single value feeds the sitemap,
robots.txt, canonical links and the Open Graph and Twitter previews.

Until it is set, every build is treated as a private preview: pages carry `noindex`,
robots.txt disallows all crawlers and the sitemap uses `localhost`. `npm run release` refuses to
build without a real `https://` address, so a preview cannot be published by accident.

**Cloudflare Pages or Netlify (free tiers):** connect the repository, use `npm run build` as the
build command and `out` as the output directory, and set `SITE_URL`. A custom domain can be added
in the host's dashboard.

**GitHub Pages:** for a project site at `https://<user>.github.io/<repo>/`, build with
`BASE_PATH=/<repo> SITE_URL=https://<user>.github.io/<repo> npm run build` and publish `/out`
(for example with the `actions/deploy-pages` workflow). For a user site (`<user>.github.io`)
leave `BASE_PATH` empty. Add an empty `out/.nojekyll` file so the `_next` folder is served.

**Any other host:** upload the contents of `/out`. Configure the host to serve `404.html`
for missing pages.

After deploying, update the "Portfolio" link in the CV PDF, which currently points to an
older site.

## What is and is not in the public build

Only `/public` and the pages generated from `/content` are published. Drafts (`"draft": true`)
are excluded from every build. `private/`, `docs/`, `scripts/` and the original reports are
never copied to `/out`. Anything you place in `/public` can be downloaded by anyone once the
site is live, so keep confidential drawings, models and full reports out of it.

## 3D models

Section JSON can list `models` (STL or GLB exported from your own CAD). The viewer loads
three.js only when a visitor presses "View in 3D", so pages without models, and visitors who
never open one, pay nothing. It shows orbit, zoom, standard views, wireframe and the model's
envelope dimensions, and can be driven by keyboard. No model is generated or approximated:
if there is no file, there is no viewer. See `docs/ADDING-PROJECTS.md`.

## Accessibility and performance

The site has semantic landmarks, a skip link and a keyboard-operable mobile menu. Every figure has alt text. Every control can
be reached with the keyboard, including the gallery lightbox (arrow keys, Escape) and the
widgets. Light and dark themes follow the system setting, and the header toggle overrides it.
Animation is switched off when the visitor asks for reduced motion. Fonts are self-hosted,
images are WebP with responsive sizes and lazy loading, and the maths is rendered at build time.
Pages print as clean summaries, with the expandable calculations opened.
