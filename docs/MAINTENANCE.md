# Maintenance guide

## Routine tasks

| Task | How |
| --- | --- |
| Edit text, reorder, feature or hide a project | `npm run studio`, or edit `content/` by hand |
| Add an image | Studio, Media and files; or `npm run media -- file.png slug/name` |
| Add a video or 3D model | Studio (MP4, WebM, STL, GLB); reference it as described in `ADDING-PROJECTS.md` |
| Replace the CV | Studio, Replace the CV (the date updates itself) |
| Check before publishing | `npm run check` |
| Build a preview | `npm run build`, then `npm start` |
| Build for publishing | `npm run release` (needs the real address in `siteUrl` or `SITE_URL`) |

## Re-creating the report figures from the original PDFs

The figures in `public/media` were extracted from the four report PDFs, which are only read.
To regenerate them (for example after changing a crop):

```bash
# needs poppler-utils (pdfimages) and Python 3 with Pillow
scripts/source/extract-images.sh <folder-with-the-report-PDFs> /tmp/report-images
python3 -I scripts/source/extract-figures.py /tmp/report-images public/media
```

The crop of every figure is listed in `SEL` at the top of `extract-figures.py`. Only figures that
the content references are written; add `--all` to write every figure in the list. Entries added
through the studio are kept. Re-running this against the original PDFs reproduces all 92 published
figures with identical dimensions (checked 30 November 2026).

## Dependencies

All versions are pinned in `package.json` and `package-lock.json`, so `npm ci` installs exactly
what was tested. As of 30 November 2026 `npm audit` reports no known vulnerabilities. A nested
`postcss` is overridden to a patched release; remove the override when Next.js ships one itself.

To update safely:

```bash
npm outdated
npm install next@<version> --save-exact     # stay on 15.5.x unless you want to test a major upgrade
npm run typecheck && npm run check && npm run build
```

Then click through the site once, including the widgets and the 3D viewer. The site has no
server, so most server-side advisories for Next.js do not affect the published files. They do
matter for `npm run dev` and the studio, which should only ever run on your own computer.

## Testing

The checks used for this release were Playwright scripts. They check:

- every page at 1440 x 900, 1280 x 800, 820 x 1180 and 390 x 844, in light and dark mode
- console errors, failed requests and horizontal overflow
- every interaction: theme, search and filters, lightbox, charts, sliders, details, KaTeX, the CV
  download, the mobile menu, section navigation, previous and next, print, and a full crawl of the
  internal links

To repeat the main check by hand, build, run `npm start`, and use your browser's device toolbar
at those sizes.

## Keeping the site honest

- Every number carries an evidence label. Keep them accurate when you update results.
- The em dash check in `npm run check` covers all content. Keep using "to" for ranges.
- Anything placed in `public/` is downloadable once the site is live.
- `private/` holds the source register (claim to file and page), backups and unused media. It is
  never published or committed.
