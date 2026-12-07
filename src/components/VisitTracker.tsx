"use client";

import { useEffect } from "react";
import { hasSeenIntro } from "@/lib/intro";
import { track } from "@/lib/track";

let sent = false; // guards React strict-mode double effects

export default function VisitTracker() {
  useEffect(() => {
    if (sent) return;
    sent = true;
    track({
      type: "visit",
      data: {
        referrer: document.referrer,
        returning: hasSeenIntro(),
        screen: `${window.screen.width}x${window.screen.height}`,
      },
    });
  }, []);
  return null;
}
