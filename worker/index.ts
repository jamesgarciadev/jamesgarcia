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

async function handleTrack(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  // only accept events sent from the site itself
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== url.host) return new Response("Forbidden", { status: 403 });

  const text = await request.text();
  if (text.length > MAX_BODY) return new Response("Payload Too Large", { status: 413 });

  let body: { sid?: unknown; type?: unknown; data?: Record<string, unknown> };
  try {
    body = JSON.parse(text);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  const sid = typeof body.sid === "string" ? body.sid : "";
  if (!SID_RE.test(sid)) return new Response("Bad Request", { status: 400 });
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
      update = env.DB.prepare(
        "UPDATE visits SET referrer = ?, screen = ?, is_returning = ? WHERE sid = ?",
      ).bind(clip(str(data.referrer), 500), clip(str(data.screen), 20), data.returning ? 1 : 0, sid);
      break;
    case "intro_shown":
      update = env.DB.prepare("UPDATE visits SET intro_shown = 1 WHERE sid = ?").bind(sid);
      break;
    case "intro_exit": {
      const via = str(data.via);
      if (!via || !EXITS.has(via)) return new Response("Bad Request", { status: 400 });
      // first exit wins — a later page-hide must not overwrite "proceed"
      update = env.DB.prepare(
        `UPDATE visits SET intro_exit = ?, intro_interacted = ?, intro_seconds = ?,
           intro_score = ?, intro_game_overs = ?
         WHERE sid = ? AND intro_exit IS NULL`,
      ).bind(via, data.interacted ? 1 : 0, int(data.seconds), int(data.score), int(data.gameOvers), sid);
      break;
    }
    case "intro_replay":
      update = env.DB.prepare("UPDATE visits SET replays = replays + 1 WHERE sid = ?").bind(sid);
      break;
    default:
      return new Response("Bad Request", { status: 400 });
  }

  await env.DB.batch([ensureRow, update]);
  return noContent();
}

// ── helpers ───────────────────────────────────────────────────────────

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
