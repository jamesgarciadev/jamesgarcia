// The mini-game intro plays on a visitor's first visit only. Once they proceed
// (or skip) we remember it, so returning visitors land straight on the site.
// Storage can be unavailable (private mode, blocked site data) — every access is
// guarded, and the worst case is simply seeing the intro again.

import { track } from "@/lib/track";

export const INTRO_SEEN_KEY = "intro-seen";
export const INTRO_SEEN_ATTR = "data-intro-seen";

/**
 * Runs inline in <head> before first paint: marks <html> so CSS can hide the
 * statically rendered overlay without a flash on return visits.
 */
export const introSeenScript = `try{if(localStorage.getItem(${JSON.stringify(
  INTRO_SEEN_KEY,
)})){document.documentElement.setAttribute(${JSON.stringify(INTRO_SEEN_ATTR)},"")}}catch(e){}`;

export function hasSeenIntro(): boolean {
  return document.documentElement.hasAttribute(INTRO_SEEN_ATTR);
}

export function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    // storage blocked — the intro will just show again next visit
  }
}

export function replayIntro() {
  track({ type: "intro_replay" });
  try {
    localStorage.removeItem(INTRO_SEEN_KEY);
  } catch {
    // ignore
  }
  window.scrollTo(0, 0);
  window.location.reload();
}
