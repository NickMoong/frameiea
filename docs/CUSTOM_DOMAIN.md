# Custom Domain Setup for GitHub Pages

Frameiea deploys automatically to GitHub Pages via `.github/workflows/deploy.yml`. Follow this guide to connect a custom domain (for example, `frameiea.com` or `studio.example.com`) to your fork or the main deployment.

---

## 1. Add `public/CNAME`

Create `public/CNAME` containing **only the bare domain name** without `https://`, protocol, or trailing slash:

```text
frameiea.example.com
```

Because Vite copies everything inside `public/` into `dist/`, `dist/CNAME` will automatically be included in every production build.

---

## 2. Configure DNS Records

At your domain registrar or DNS provider:

### Option A: Apex / Root Domain (`example.com`)
Add all four GitHub Pages `A` records for `@`:

| Type | Host | Value |
| :---: | :---: | :--- |
| `A` | `@` | `185.199.108.153` |
| `A` | `@` | `185.199.109.153` |
| `A` | `@` | `185.199.110.153` |
| `A` | `@` | `185.199.111.153` |

And add a `www` `CNAME` record so `www.example.com` redirects cleanly:

| Type | Host | Value |
| :---: | :---: | :--- |
| `CNAME` | `www` | `nickmoong.github.io` |

### Option B: Subdomain (`studio.example.com`)
Add a single `CNAME` record:

| Type | Host | Value |
| :---: | :---: | :--- |
| `CNAME` | `studio` | `nickmoong.github.io` |

---

## 3. Bind the Custom Domain in GitHub Pages & Enforce HTTPS

Using the GitHub CLI (`gh`), set the custom domain on the repository's Pages configuration:

```bash
gh api --method PUT repos/NickMoong/frameiea/pages -f cname=frameiea.example.com
```

Or configure it in the web UI under **Repository → Settings → Pages → Custom domain**.

Once DNS propagation completes and GitHub provisions the TLS certificate:

1. Enable **Enforce HTTPS** in **Settings → Pages** (or via API with `-F https_enforced=true`).
2. Confirm `https://<your-domain>/` loads with a valid certificate.

---

## 4. Update Canonical URLs Across the Repository

Replace `https://nickmoong.github.io/frameiea/` with your custom domain URL in the following files:

| File | What to Update |
| :--- | :--- |
| [`src/config/site.ts`](../src/config/site.ts) | Update `SITE_CONFIG.siteUrl` |
| [`index.html`](../index.html) | Update `<link rel="canonical">`, `og:url`, `og:image`, and `twitter:image` |
| [`public/robots.txt`](../public/robots.txt) | Update `Sitemap:` URL to `https://<your-domain>/sitemap.xml` |
| [`public/sitemap.xml`](../public/sitemap.xml) | Update `<loc>` to `https://<your-domain>/` |
| [`package.json`](../package.json) | Optionally add `"homepage": "https://<your-domain>/"` |
| [`README.md`](../README.md) | Update launch badge and screenshot link URLs (and [`README.ko.md`](../README.ko.md)) |

---

## 5. Verify Locally Before Pushing

```bash
npm run typecheck
npm test
npm run build
```

Verify that `dist/CNAME`, `dist/robots.txt`, `dist/sitemap.xml`, `dist/manifest.webmanifest`, and `dist/og-image.png` are present in `dist/`, then push to `main` to trigger `.github/workflows/deploy.yml`.

---

## Base Path

Builds expect to be served from the root of a domain. When the site lives under a sub-path (for example `https://user.github.io/frameiea/`), set `FRAMEIEA_BASE_PATH` at build time:

```bash
FRAMEIEA_BASE_PATH=/frameiea/ npm run build
```

The GitHub Pages workflow reads the right value from the repository's Pages settings, so it needs no change when you add or remove a custom domain. Redeploy after changing the domain.
