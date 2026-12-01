'use client';
import { useEffect, useState } from 'react';

type Mode = 'light' | 'dark';

function current(): Mode {
  const set = document.documentElement.dataset.theme as Mode | undefined;
  if (set === 'light' || set === 'dark') return set;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function ThemeToggle() {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => setMode(current()), []);
  function toggle() {
    const next: Mode = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { /* storage unavailable */ }
    setMode(next);
  }
  const word = mode === 'dark' ? 'Dark' : mode === 'light' ? 'Light' : 'Theme';
  // the accessible name starts with the visible word, as speech-input users say what they see
  const label = `${word}: switch to ${mode === 'dark' ? 'light' : 'dark'} mode`;
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label}
      className="mono inline-flex h-9 items-center gap-2 border border-line px-3 text-ink-2 hover:border-ink hover:text-ink">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" />
        <path d="M7 1 A6 6 0 0 1 7 13 Z" fill="currentColor" />
      </svg>
      <span className="hidden sm:inline">{word}</span>
    </button>
  );
}
