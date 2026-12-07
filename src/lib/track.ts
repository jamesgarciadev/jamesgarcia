// Minimal first-party visit tracking. Events go to the site's own Worker
// (/api/track), which adds the IP and location server-side and stores them in D1.
// Nothing here throws: if storage or the network is unavailable, tracking is
// silently skipped and the site works as usual.

export type TrackEvent =
  | { type: "visit"; data: { referrer: string; returning: boolean; screen: string } }
  | { type: "intro_shown" }
  | { type: "intro_exit"; data: IntroExit }
  | { type: "intro_replay" };

export interface IntroExit {
  /** how the visitor left the intro */
  via: "proceed" | "skip" | "left_page";
  /** steered the ship (keys or pointer) at least once */
  interacted: boolean;
  /** seconds the game was playable before they left */
  seconds: number;
  score: number;
  gameOvers: number;
}

const SESSION_KEY = "visit-sid";
let sid: string | null = null;

function sessionId(): string {
  if (sid) return sid;
  try {
    sid = sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, sid);
    }
  } catch {
    sid = crypto.randomUUID();
  }
  return sid;
}

export function track(event: TrackEvent) {
  // only the deployed build talks to the Worker; `next dev` has no /api/track
  if (process.env.NODE_ENV !== "production") return;
  try {
    const body = JSON.stringify({ sid: sessionId(), ...event });
    // text/plain keeps sendBeacon a "simple" request in every browser; the Worker parses JSON
    const blob = new Blob([body], { type: "text/plain" });
    // sendBeacon survives page unloads (reloads, tab closes)
    if (!navigator.sendBeacon?.("/api/track", blob)) {
      void fetch("/api/track", { method: "POST", body: blob, keepalive: true }).catch(() => {});
    }
  } catch {
    // never let tracking break the page
  }
}
