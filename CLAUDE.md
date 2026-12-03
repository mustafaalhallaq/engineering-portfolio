# Working on this portfolio

- Production is `main` (GitHub Pages, deployed by .github/workflows/pages.yml). V5 work happens on `v5-dev`. Never merge, deploy, tag or force-push without Mustafa's explicit approval.
- The repository is public. Private development documents live in `private/` (gitignored), including `private/v5/` (requirements, progress, decisions, asset register, bugs, acceptance matrix). Read them before continuing V5 work; never commit them.
- Every model file in the build must be on `scripts/public-models.json` by path and SHA-256; `npm run build` fails otherwise (scripts/check-public.mjs). Only add entries for approved assets.
- Never publish team CAD, rover geometry or results, Epsilon or client material, private Khutwa data, third-party models, unredacted personal documents or internal registers.
- Visible text: British English, no em dashes, no marketing language. Label numbers as measured, calculated, simulated or design targets; label illustrative visuals as illustrative.
- Checks: `npm run typecheck`, `npm run check`, `npm run build`. Serve with `npm start`.
- V5 home opening: `components/v5/TestSectionHero.tsx` and `lib/v5/test-section.ts`, data `public/models/uav-hero.bin` (made by scripts/assets/make-hero-bin.mjs), stills by scripts/capture-v5-poster.mjs.
