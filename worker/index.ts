// Cloudflare Worker for the static Next.js export.
//
//   jamesgarciaph.net/api/track  → records visit / intro-game events into D1
//   everything else              → static files (out/), served directly by
//                                  Cloudflare without running this Worker
//
// The visitor dashboard is NOT part of this Worker — it runs only on your
// machine (worker/admin.ts, `npm run admin`).

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** delete visits older than this many days (default 90) */
  RETENTION_DAYS?: string;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/track") return handleTrack(request, env, url);
    return env.ASSETS.fetch(request);
  },

  // daily cron: keep only recent data
  async scheduled(_controller, env) {
    const days = Number(env.RETENTION_DAYS) || 90;
    const cutoff = Date.now() - days * 86_400_000;
    await env.DB.prepare("DELETE FROM visits WHERE last_seen < ?").bind(cutoff).run();
  },
} satisfies ExportedHandler<Env>;

// ── tracking ──────────────────────────────────────────────────────────

const SID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXITS = new Set(["proceed", "skip", "left_page"]);
const MAX_BODY = 2048;

const noContent = () => new Response(null, { status: 204 });

// Anything that isn't a well-formed event from the site gets exactly what any
// unknown URL gets (the site's 404 page), so the endpoint reveals nothing.
function notFound(env: Env, url: URL): Promise<Response> {
  return env.ASSETS.fetch(new Request(url, { method: "GET" }));
}

async function handleTrack(request: Request, env: Env, url: URL): Promise<Response> {
  const hidden = () => notFound(env, url);

  if (request.method !== "POST") return hidden();

  // only accept events sent by the site's own pages
  const origin = request.headers.get("Origin");
  if (!origin || !sameHost(origin, url.host)) return hidden();
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") return hidden();

  const text = await request.text();
  if (text.length > MAX_BODY) return hidden();

  let body: { sid?: unknown; type?: unknown; data?: Record<string, unknown> };
  try {
    body = JSON.parse(text);
  } catch {
    return hidden();
  }
  const sid = typeof body.sid === "string" ? body.sid : "";
  if (!SID_RE.test(sid)) return hidden();
  const data = body.data && typeof body.data === "object" ? body.data : {};
  const now = Date.now();

  // every event makes sure the visit row exists (first event wins the IP/location)
  const cf = request.cf as IncomingRequestCfProperties | undefined;
  const ensureRow = env.DB.prepare(
    `INSERT INTO visits (sid, first_seen, last_seen, ip, country, region, city, network, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (sid) DO UPDATE SET last_seen = excluded.last_seen`,
  ).bind(
    sid,
    now,
    now,
    request.headers.get("CF-Connecting-IP"),
    cf?.country ?? null,
    cf?.region ?? null,
    cf?.city ?? null,
    cf?.asOrganization ?? null,
    clip(request.headers.get("User-Agent"), 400),
  );

  let update: D1PreparedStatement;
  switch (body.type) {
    case "visit":
      // a replay reloads the page in the same tab session: keep the original
      // referrer and returning flag instead of overwriting them
      update = env.DB.prepare(
        `UPDATE visits SET referrer = COALESCE(referrer, ?), screen = COALESCE(screen, ?),
           is_returning = MAX(is_returning, ?) WHERE sid = ?`,
      ).bind(clip(str(data.referrer), 500), clip(str(data.screen), 20), data.returning ? 1 : 0, sid);
      break;
    case "intro_shown":
      update = env.DB.prepare("UPDATE visits SET intro_shown = 1 WHERE sid = ?").bind(sid);
      break;
    case "intro_exit": {
      const via = str(data.via);
      if (!via || !EXITS.has(via)) return hidden();
      // The first exit is the visitor's outcome (played / proceeded / skipped / left).
      // Later exits come from "Play" replays: they add time and game overs, keep the best score.
      update = env.DB.prepare(
        `UPDATE visits SET
           intro_exit = COALESCE(intro_exit, ?1),
           intro_interacted = MAX(COALESCE(intro_interacted, 0), ?2),
           intro_seconds = COALESCE(intro_seconds, 0) + ?3,
           intro_score = MAX(COALESCE(intro_score, 0), ?4),
           intro_game_overs = COALESCE(intro_game_overs, 0) + ?5
         WHERE sid = ?6`,
      ).bind(via, data.interacted ? 1 : 0, int(data.seconds), int(data.score), int(data.gameOvers), sid);
      break;
    }
    case "intro_replay":
      update = env.DB.prepare("UPDATE visits SET replays = replays + 1 WHERE sid = ?").bind(sid);
      break;
    default:
      return hidden();
  }

  await env.DB.batch([ensureRow, update]);
  return noContent();
}

// ── helpers ───────────────────────────────────────────────────────────

function sameHost(origin: string, host: string): boolean {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function clip(v: string | null, max: number): string | null {
  return v == null ? null : v.slice(0, max);
}

function int(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(Math.round(n), 10_000_000)) : 0;
}
