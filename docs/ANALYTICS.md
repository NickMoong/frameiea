# Privacy-First Usage Metrics Setup

Frameiea is **100% local-first** and never uploads user scripts, images, or personal data.
To measure real-world adoption (active visitors, format usage, export counts) without cookies or PII, `src/adapters/analytics.ts` supports four zero-cookie providers via GitHub Actions repository variables.

## Option 1: Google Analytics 4 (GA4 — Official)

1. Go to [analytics.google.com](https://analytics.google.com/) (or your Firebase Console → Analytics) and create a Web data stream for `https://frameiea.com/`.
2. Copy the **Measurement ID** (`G-XXXXXXXXXX`).
3. Set `VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX`:
   - **GitHub Pages**: Repo **Settings → Secrets and variables → Actions → Variables** → add `VITE_GA_MEASUREMENT_ID`
   - **Firebase Hosting / local build**: Add `VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX` to `.env.production` before `npm run build`
4. Custom events (`export_done`, `script_import`, `format_switch`, `mode_switch`, `animatic_play`, `github_star_click`) appear automatically under **Reports → Engagement → Events**.

## Option 2: Umami Cloud (Cookieless + Public Dashboard)

Umami Cloud's free hobby plan gives you pageviews, referrers, countries, **custom events** (`export_done`, `script_import`, `format_switch`, `mode_switch`, `animatic_play`, `github_star_click`), and a **shareable public dashboard URL** you can cite for open-source grants.

1. Create a free account at [cloud.umami.is](https://cloud.umami.is/) and add `frameiea.com`.
2. Copy the **Website ID** (UUID).
3. In your GitHub repo, go to **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_UMAMI_WEBSITE_ID` = `<your-website-id>`
4. Push to `main` (or trigger the **Deploy to GitHub Pages** workflow manually).

## Alternative Providers (Any One Works)

Set the corresponding GitHub Actions **Repository Variable**:

| Provider | Repository Variable(s) | Custom Events | Free Tier |
| :--- | :--- | :---: | :---: |
| **Umami Cloud** *(Recommended)* | `VITE_UMAMI_WEBSITE_ID` *(optional: `VITE_UMAMI_SCRIPT_URL`)* | Yes | Yes |
| **Cloudflare Web Analytics** | `VITE_CF_BEACON_TOKEN` | Pageviews only | Yes |
| **GoatCounter** | `VITE_GOATCOUNTER_URL` (e.g. `https://frameiea.goatcounter.com/count`) | Yes | Yes |
| **Plausible** | `VITE_PLAUSIBLE_DOMAIN` *(optional: `VITE_PLAUSIBLE_SCRIPT_URL`)* | Yes | Paid / Self-host |

## Events Tracked (Strictly Non-PII)

- `mode_switch` — `{ mode: 'canvas' | 'board' | 'scroll' }`
- `format_switch` — `{ format: 'webtoon' | 'film' | 'shorts' | 'sns' | 'animation' }`
- `export_done` — `{ type: string, format: string }`
- `script_import` — `{ cuts: number, format: string }`
- `animatic_play`
- `github_star_click` — `{ placement: 'topbar' | 'export_modal' }`

Analytics is automatically disabled on `localhost`, `127.0.0.1`, and when no provider variable is configured.
