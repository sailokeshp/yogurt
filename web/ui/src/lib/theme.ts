import { useCallback, useEffect, useState } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'theme';
const query = () => window.matchMedia('(prefers-color-scheme: dark)');

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch { return 'system'; }
}

export function applyTheme(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && query().matches);
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(dark ? 'dark' : 'light');
  root.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a0a0a' : '#f4f4f0');
}

export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>(read);

  useEffect(() => {
    applyTheme(choice);
    const q = query();
    const on = () => choice === 'system' && applyTheme('system');
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, [choice]);

  const set = useCallback((c: ThemeChoice) => {
    try { c === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, c); } catch { /* storage may be blocked */ }
    setChoice(c);
  }, []);

  return [choice, set];
}
