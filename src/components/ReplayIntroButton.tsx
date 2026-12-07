"use client";

import { Gamepad2 } from "lucide-react";
import { replayIntro } from "@/lib/intro";

export default function ReplayIntroButton() {
  return (
    <button
      type="button"
      onClick={replayIntro}
      className="flex items-center gap-1.5 font-mono text-zinc-500 transition-colors hover:text-emerald-400"
    >
      <Gamepad2 size={14} aria-hidden />
      Replay intro game
    </button>
  );
}
