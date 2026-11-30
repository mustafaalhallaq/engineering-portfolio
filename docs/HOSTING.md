# Hosting and updating the site

The site is hosted free on **GitHub Pages**, from your own public repository. GitHub Actions
builds and publishes it on every push to `main`. Nothing here costs money. A custom domain is
optional and is the only thing that would cost money, at about 10 USD a year.

| | |
| --- | --- |
| Public address | https://mustafaalhallaq.github.io/engineering-portfolio/ |
| Source | https://github.com/mustafaalhallaq/engineering-portfolio (public, your account) |
| Deployment | `.github/workflows/pages.yml` (build with `npm run release`, then publish `out/`) |
| Base path | `/engineering-portfolio`, set in the workflow as `BASE_PATH` |
| Node version | 22 (set by `.node-version`) |

## One-time setting

In the repository, open **Settings → Pages** and under **Build and deployment** set **Source**
to **GitHub Actions**. That is all. The first deployment runs on the next push, or from
**Actions → Deploy to GitHub Pages → Run workflow**.

## Everyday updates

1. Get the source on your computer (first time only):
   ```bash
   git clone https://github.com/mustafaalhallaq/engineering-portfolio.git
   cd engineering-portfolio
   npm install
   ```
2. Run `npm run studio` and edit at http://localhost:4321. Press **Check content**, then **Preview**.
3. Commit and push:
   ```bash
   git add -A
   git commit -m "Describe the change"
   git push
   ```
4. The **Actions** tab shows the build. About two minutes later the site is updated. If a build
   fails, the live site keeps the previous version. To undo a change, use `git revert` and push.

The studio only runs on your own computer. Visitors never see it, and there is no login to protect.

## Replacing the CV

There are two versions of the CV:

- `Mustafa_Alhallaq_CV_web` has no phone number, and is the one the website offers.
- `Mustafa_Alhallaq_CV` includes your phone number. Use it for applications.

Edit the Word file and export it to PDF. Then upload the web version in the studio
(**Replace the CV**), or copy it to `public/documents/Mustafa_Alhallaq_CV.pdf`, and push.

## Custom domain (optional, costs money)

If you buy a domain later:

1. Add it under **Settings → Pages → Custom domain**.
2. In `.github/workflows/pages.yml`, set `BASE_PATH` to empty and `SITE_URL` to the new address.
3. Change `siteUrl` in `content/site.json` and the link in the CV, then push.

## What is never published

The repository is **public**, so everything in it can be read by anyone.

- `private/` holds the source register, held-back material, backups and the open-questions list.
  It is excluded by `.gitignore` and stays only on your computer and in the project files.
- Never commit reports, company files, CAD you have not cleared, or anything with passwords or keys.
- Drafts (`"draft": true`) and files whose names start with `_` are not built, but they are still
  visible in the public repository. Keep anything confidential in `private/`.
- Anything in `public/` is downloadable from the live site.
