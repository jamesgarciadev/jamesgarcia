# jamesgarciaph.net

Personal portfolio of Jimmy James Garcia — a single-page site built with Next.js 16
(App Router), React 19, Tailwind CSS v4, and three.js, exported as static files and
served from Cloudflare.

## Development

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint
npm run build   # static export to out/
```

## Editing content

All copy lives in [`src/data/portfolio.ts`](src/data/portfolio.ts): profile, about,
experience, skills, projects, and socials. Project `demoUrl` / `repoUrl` are optional —
leave them out and the link icons are hidden. `siteUrl` drives the canonical URL,
sitemap, robots.txt, and social-preview metadata.

Replace [`public/resume.pdf`](public/resume.pdf) to update the downloadable CV.

## Structure

| Path | What it is |
| --- | --- |
| `src/app/layout.tsx` | Root layout, SEO metadata, JSON-LD, pre-paint intro script |
| `src/app/page.tsx` | The single page — composes the sections |
| `src/app/opengraph-image.png` | Link-preview image (1200×630) |
| `src/app/robots.ts`, `sitemap.ts` | Generated `robots.txt` and `sitemap.xml` |
| `src/components/LoadingScreen.tsx` | three.js mini-game intro (first visit only; skippable) |
| `src/components/GalagaWeb.tsx` | Animated hero background + navbar on/off toggle |
| `src/lib/intro.ts` | Remembers that a visitor has seen the intro |
| `src/lib/track.ts` | Sends visit / intro-game events to `/api/track` |
| `worker/` | Tracking Worker (`index.ts`) and local-only dashboard (`admin.ts`) |
| `migrations/` | D1 database schema |
| `public/assets/` | Player-ship model and vendored Draco decoder |

## Visitor analytics

The site sends small events to `/api/track` (visit, intro shown, how the intro was left,
score, time played, replays). A Worker ([`worker/index.ts`](worker/index.ts)) adds the IP,
location, and network from Cloudflare and stores one row per tab session in D1. Only
`/api/*` runs the Worker; all other files are served directly by Cloudflare. Rows older
than `RETENTION_DAYS` (90) are deleted by a daily cron.

The **dashboard runs only on your machine**
([`worker/admin.ts`](worker/admin.ts), [`wrangler.admin.jsonc`](wrangler.admin.jsonc)). It
reads the live D1 database through your Cloudflare login. The deployed site has no admin
pages at all.

```bash
npx wrangler login   # once per machine
npm run admin        # → http://127.0.0.1:8788
```

### One-time Cloudflare setup (before the first deploy)

1. Create the database:
   ```bash
   npx wrangler d1 create portfolio-visits
   ```
   Paste the printed `database_id` into **both** `wrangler.jsonc` and `wrangler.admin.jsonc`.
2. Create the table:
   ```bash
   npm run db:migrate
   ```
3. Push. Cloudflare Builds runs `next build` and `wrangler deploy`.

### Testing the tracking locally

```bash
npx wrangler d1 migrations apply portfolio-visits --local
npm run preview      # site with tracking on http://127.0.0.1:8787, writing to a local D1
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` writes a static site to
`out/`. [`wrangler.jsonc`](wrangler.jsonc) serves that folder as Cloudflare Workers
static assets — Cloudflare Builds runs the build on push to `main`.
