// Local-only visitor dashboard. Never deployed.
//
//   npm run admin   →   http://127.0.0.1:8788
//
// Runs on your machine with `wrangler dev` (see wrangler.admin.jsonc) and reads
// the LIVE D1 database through your own Cloudflare login (`npx wrangler login`).
// The deployed site has no admin code at all, so there is nothing to protect online.

import { adminPage } from "./admin-page";

interface Env {
  DB: D1Database;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // belt and braces: if this ever got deployed by mistake, it serves nothing
    if (!LOCAL_HOSTS.has(url.hostname)) return new Response("Not Found", { status: 404 });

    const headers = { "Cache-Control": "no-store" };

    if (url.pathname === "/") {
      return new Response(adminPage, {
        headers: {
          ...headers,
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
        },
      });
    }

    if (url.pathname === "/api/visits") {
      const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 7, 1), 365);
      const since = Date.now() - days * 86_400_000;
      const { results } = await env.DB.prepare(
        "SELECT * FROM visits WHERE first_seen >= ? ORDER BY first_seen DESC LIMIT 2000",
      )
        .bind(since)
        .all();
      // your public IP, so "Hide my IP" can drop your own visits
      const me = await publicIp();
      return Response.json({ user: "local", me, days, visits: results }, { headers });
    }

    return new Response("Not Found", { status: 404, headers });
  },
} satisfies ExportedHandler<Env>;

let cachedIp: string | null = null;

async function publicIp(): Promise<string | null> {
  if (cachedIp) return cachedIp;
  try {
    // Cloudflare's own trace endpoint echoes the caller's IP as "ip=..."
    const text = await (await fetch("https://1.1.1.1/cdn-cgi/trace")).text();
    cachedIp = /^ip=(.+)$/m.exec(text)?.[1] ?? null;
  } catch {
    cachedIp = null;
  }
  return cachedIp;
}
