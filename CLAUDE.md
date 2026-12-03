# Working on this portfolio

Static Next.js 15 site (React 19, TypeScript, Tailwind 4, three.js 0.170), exported to `out/` and published on GitHub Pages under `/engineering-portfolio/`. This repository is public.

## Commands
- `npm run build`: prebuild (OG images, PDF.js worker copy), static export, then `check-public` on `out/`. A build that prints anything other than "out/ is clean" must not be published.
- `npm run check`: content validator (projects, credentials, timeline links, skills evidence). `npm run release` runs it in strict mode before building.
- `npm run typecheck`, `npm run studio` (local content studio on localhost only).
- `node scripts/regress.mjs <url>`: browser regression checks. `node scripts/capture-posters.mjs <url>`: re-capture home poster frames after any change to the home exhibits (needs `NODE_PATH=$(npm root -g)` for Playwright).

## Content rules
- All visible text comes from `content/*.json` and `content/projects/*.json`. `content/credentials.json` is the single source for certificates, awards and programmes; `profile.awards` is derived from it.
- Every quoted figure carries an `evidence` basis (measured, calculated, simulated, reported, design target, from CAD). Never upgrade a basis, never invent a value, never add velocity or pressure fields that were not solved.
- Certificates: only unchanged original PDFs, listed in credentials.json with their SHA-256. The one exception is a redacted copy the owner has approved (true redaction, image only, no text layer), marked with `document.redacted` saying what was removed. `check-content` and `check-public` reject any other PDF. No generated or recreated certificates.
- Natural British English. No em dashes in visible text. No marketing superlatives.

## Never publish
Team CAD or rover geometry without team consent, team numerical results, Epsilon or client material, private Khutwa financials, third-party GrabCAD models, unredacted personal documents, internal evidence registers, private lab pages, working archives, secrets, debug overlays. `scripts/public-models.json` lists the only models allowed in the public build.

## 3D home
`lib/v2/stage.ts` (renderer, quality tiers, idle suspension), `lib/v2/ink.ts` and `look.ts` (drawing-office materials), `lib/v2/scenes/assembly.ts` (the exhibition hall and chapter choreography), `lib/v2/hall.ts` (plinths, datum line, wing suspension). Respect `prefers-reduced-motion`; every animation must be interruptible.

## Process
Development happens on a branch; nothing is merged to `main` or deployed without the owner's explicit approval. Do not force-push. Private planning documents are kept outside this repository.
