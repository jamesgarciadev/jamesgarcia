// Self-contained visitor dashboard, served locally by worker/admin.ts.
// All visitor-supplied values (user agent, referrer, location) are rendered with
// textContent — never innerHTML — so a crafted visit can't inject script here.

export const adminPage = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Visitors · jamesgarciaph.net</title>
<style>
  :root { color-scheme: dark; --bg:#09090b; --card:#18181b; --line:#27272a; --text:#f4f4f5; --muted:#a1a1aa; --faint:#71717a; --accent:#34d399; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width:1280px; margin:0 auto; padding:24px 16px 48px; }
  header { display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between; margin-bottom:20px; }
  h1 { font-size:20px; margin:0; } h1 span { color:var(--accent); font-family:ui-monospace, monospace; }
  .who { color:var(--faint); font-size:12px; }
  .controls { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
  select, input[type=search] { background:var(--card); color:var(--text); border:1px solid var(--line); border-radius:6px; padding:6px 10px; font:inherit; }
  label.chk { display:flex; gap:6px; align-items:center; color:var(--muted); cursor:pointer; }
  button { background:transparent; color:var(--accent); border:1px solid #10b98166; border-radius:6px; padding:6px 12px; font:inherit; cursor:pointer; }
  button:hover { background:#10b9811a; }
  .cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px; margin-bottom:20px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .card b { display:block; font-size:24px; font-variant-numeric:tabular-nums; }
  .card span { color:var(--muted); font-size:12px; }
  .wrap { overflow-x:auto; border:1px solid var(--line); border-radius:10px; }
  table { width:100%; border-collapse:collapse; min-width:1000px; }
  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { position:sticky; top:0; background:var(--card); color:var(--muted); font-weight:500; font-size:12px; }
  tr:last-child td { border-bottom:0; }
  td.mono { font-family:ui-monospace, monospace; font-size:12px; }
  td.dim { color:var(--muted); font-size:12px; max-width:220px; overflow-wrap:anywhere; }
  .tag { display:inline-block; padding:1px 8px; border-radius:999px; font-size:12px; white-space:nowrap; }
  .played { background:#10b98126; color:#34d399; }
  .proceed { background:#3b82f626; color:#93c5fd; }
  .skip { background:#f59e0b26; color:#fcd34d; }
  .left { background:#ef444426; color:#fca5a5; }
  .none { background:#27272a; color:#a1a1aa; }
  .again { background:#a855f726; color:#d8b4fe; margin-left:4px; }
  .me { color:var(--accent); font-size:11px; margin-left:4px; }
  .empty, .error { padding:32px; text-align:center; color:var(--muted); }
  .error { color:#fca5a5; }
  footer { margin-top:12px; color:var(--faint); font-size:12px; }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1><span>&lt;admin /&gt;</span> Visitors</h1>
      <div class="who" id="who"></div>
    </div>
    <div class="controls">
      <select id="days" aria-label="Time range">
        <option value="1">Last 24 hours</option>
        <option value="7" selected>Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
      </select>
      <input type="search" id="q" placeholder="Filter IP, place, network…" aria-label="Filter">
      <label class="chk"><input type="checkbox" id="hideMe" checked> Hide my IP</label>
      <button id="refresh" type="button">Refresh</button>
    </div>
  </header>

  <section class="cards" id="cards" aria-label="Summary"></section>

  <div class="wrap">
    <table>
      <thead><tr>
        <th>When</th><th>IP</th><th>Location</th><th>Network</th><th>Device</th>
        <th>Referrer</th><th>Visitor</th><th>Intro game</th><th>Played</th><th>Score</th>
      </tr></thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
  <footer>"Played" = steered the ship and stayed at least 5 seconds. Data older than the retention window is deleted daily.</footer>
</main>
<script>
(() => {
  const $ = (id) => document.getElementById(id);
  let data = { visits: [], me: null };

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  };

  function introOutcome(v) {
    if (!v.intro_shown) return v.is_returning ? ["Seen before", "none"] : ["Not shown", "none"];
    if (!v.intro_exit) return ["No exit recorded", "none"];
    if (v.intro_interacted && v.intro_seconds >= 5) return ["Played", "played"];
    if (v.intro_exit === "skip") return ["Skipped", "skip"];
    if (v.intro_exit === "left_page") return ["Left during intro", "left"];
    return ["Proceeded", "proceed"];
  }

  function device(ua) {
    if (!ua) return "—";
    const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
      : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other";
    const br = /bot|crawl|spider|preview/i.test(ua) ? "Bot" : /Edg\\//.test(ua) ? "Edge" : /OPR\\//.test(ua) ? "Opera"
      : /Firefox\\//.test(ua) ? "Firefox" : /Chrome\\//.test(ua) ? "Chrome" : /Safari\\//.test(ua) ? "Safari" : "Other";
    return br + " · " + os;
  }

  function referrer(r) {
    if (!r) return "Direct";
    try { return new URL(r).hostname.replace(/^www\\./, ""); } catch { return r; }
  }

  function when(ms) {
    const d = new Date(ms);
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function filtered() {
    const q = $("q").value.trim().toLowerCase();
    return data.visits.filter((v) => {
      if ($("hideMe").checked && data.me && v.ip === data.me) return false;
      if (!q) return true;
      return [v.ip, v.city, v.region, v.country, v.network, v.referrer, v.user_agent]
        .some((f) => f && String(f).toLowerCase().includes(q));
    });
  }

  function render() {
    const list = filtered();
    const count = (fn) => list.filter(fn).length;
    const outcome = (v) => introOutcome(v)[1];
    const stats = [
      ["Visits", list.length],
      ["Unique IPs", new Set(list.map((v) => v.ip)).size],
      ["Saw the intro", count((v) => v.intro_shown)],
      ["Played", count((v) => outcome(v) === "played")],
      ["Proceeded", count((v) => outcome(v) === "proceed")],
      ["Skipped", count((v) => outcome(v) === "skip")],
      ["Left during intro", count((v) => outcome(v) === "left")],
      ["Returning", count((v) => v.is_returning)],
      ["Played again", count((v) => v.replays > 0)],
    ];
    const cards = $("cards");
    cards.replaceChildren(...stats.map(([label, n]) => {
      const c = el("div", "card");
      c.append(el("b", null, n), el("span", null, label));
      return c;
    }));

    const body = $("rows");
    if (!list.length) {
      const tr = el("tr"); const td = el("td", "empty", "No visits in this range yet.");
      td.colSpan = 10; tr.append(td); body.replaceChildren(tr); return;
    }
    body.replaceChildren(...list.map((v) => {
      const tr = el("tr");
      const [label, cls] = introOutcome(v);
      const ipCell = el("td", "mono", v.ip || "—");
      if (data.me && v.ip === data.me) ipCell.append(el("span", "me", "(you)"));
      const tag = el("td"); tag.append(el("span", "tag " + cls, label));
      if (v.replays > 0) tag.append(el("span", "tag again", "Played again" + (v.replays > 1 ? " ×" + v.replays : "")));
      const place = [v.city, v.region, v.country].filter(Boolean).join(", ") || "—";
      const played = v.intro_seconds != null ? v.intro_seconds + "s" + (v.intro_game_overs ? " · " + v.intro_game_overs + " game over" + (v.intro_game_overs > 1 ? "s" : "") : "") : "—";
      tr.append(
        el("td", "mono", when(v.first_seen)),
        ipCell,
        el("td", null, place),
        el("td", "dim", v.network || "—"),
        Object.assign(el("td", "dim", device(v.user_agent)), { title: v.user_agent || "" }),
        Object.assign(el("td", "dim", referrer(v.referrer)), { title: v.referrer || "" }),
        el("td", null, v.is_returning ? "Returning" : "New"),
        tag,
        el("td", "mono", played),
        el("td", "mono", v.intro_score != null ? v.intro_score : "—"),
      );
      return tr;
    }));
  }

  async function load() {
    $("refresh").disabled = true;
    try {
      const res = await fetch("/api/visits?days=" + encodeURIComponent($("days").value), { credentials: "same-origin" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      data = await res.json();
      $("who").textContent = "Live data from Cloudflare D1" + (data.me ? " · your IP " + data.me : "");
      render();
    } catch (e) {
      const tr = el("tr"); const td = el("td", "error", "Couldn't load visits (" + e.message + ").");
      td.colSpan = 10; tr.append(td); $("rows").replaceChildren(tr);
    } finally {
      $("refresh").disabled = false;
    }
  }

  $("days").addEventListener("change", load);
  $("refresh").addEventListener("click", load);
  $("q").addEventListener("input", render);
  $("hideMe").addEventListener("change", render);
  load();
})();
</script>
</body>
</html>`;
