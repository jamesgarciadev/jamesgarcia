"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Gamepad2, Menu, X } from "lucide-react";
import { profile } from "@/data/portfolio";
import { replayIntro } from "@/lib/intro";
import { toggleBackgroundMode, useBackgroundMode } from "@/components/GalagaWeb";

const links = [
  { label: "About", href: "#about" },
  { label: "Experience", href: "#experience" },
  { label: "Skills", href: "#skills" },
  { label: "Projects", href: "#projects" },
  { label: "Contact", href: "#contact" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const bgMode = useBackgroundMode();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled || open
          ? "border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md"
          : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
        <Link href="#home" className="font-mono text-lg font-bold tracking-tight">
          <span className="text-emerald-400">&lt;</span>
          {profile.name.split(" ")[0].toLowerCase()}
          <span className="text-emerald-400"> /&gt;</span>
        </Link>

        {/* Desktop links */}
        <ul className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="text-sm text-zinc-400 transition-colors hover:text-emerald-400"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        {/* Background toggle + mobile menu */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={replayIntro}
            title="Play the intro game again"
            className="hidden items-center gap-1.5 rounded-md border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-400 md:flex"
          >
            <Gamepad2 size={14} aria-hidden />
            Play
          </button>
          <a
            href={profile.resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1.5 rounded-md border border-emerald-500/50 px-3 py-1.5 text-sm font-medium text-emerald-400 transition-colors hover:bg-emerald-500/10 md:flex"
          >
            <FileText size={14} aria-hidden />
            Résumé
          </a>
          <button
            type="button"
            role="switch"
            aria-checked={bgMode === "dark"}
            onClick={toggleBackgroundMode}
            aria-label="Animated background"
            title={
              bgMode === "dark"
                ? "On — animated cube web (click to hide it)"
                : "Off — plain background (click to bring the cube web back)"
            }
            className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-300 ${
              bgMode === "dark"
                ? "border-emerald-500/60 bg-emerald-500/20"
                : "border-zinc-700 bg-zinc-800"
            }`}
          >
            <span
              aria-hidden
              className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all duration-300 ${
                bgMode === "dark"
                  ? "left-[calc(100%-1.25rem)] bg-emerald-400"
                  : "left-1 bg-zinc-500"
              }`}
            />
          </button>

          {/* Mobile toggle */}
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-md text-zinc-300 transition-colors hover:text-emerald-400 md:hidden"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {/* Mobile menu */}
      {open && (
        <ul
          id="mobile-menu"
          className="flex flex-col gap-1 border-t border-zinc-800 bg-zinc-950/95 px-6 py-4 backdrop-blur-md md:hidden"
        >
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={() => setOpen(false)}
                className="block rounded-md px-2 py-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-emerald-400"
              >
                {link.label}
              </a>
            </li>
          ))}
          <li>
            <a
              href={profile.resumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-3 text-sm font-medium text-emerald-400 transition-colors hover:bg-zinc-900"
            >
              <FileText size={16} aria-hidden />
              Résumé (PDF)
            </a>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                replayIntro();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-emerald-400"
            >
              <Gamepad2 size={16} aria-hidden />
              Play the intro game
            </button>
          </li>
        </ul>
      )}
    </header>
  );
}
