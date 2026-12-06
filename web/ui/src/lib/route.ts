import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'tasks' }
  | { name: 'settings' }
  | { name: 'meeting'; id: string }
  | { name: 'add'; id: string };

export function parse(hash: string): Route {
  const h = hash || '#/';
  let m = h.match(/^#\/m\/([\w-]+)\/add$/);
  if (m) return { name: 'add', id: m[1] };
  m = h.match(/^#\/m\/([\w-]+)$/);
  if (m) return { name: 'meeting', id: m[1] };
  if (h === '#/new') return { name: 'new' };
  if (h === '#/tasks') return { name: 'tasks' };
  if (h === '#/settings') return { name: 'settings' };
  return { name: 'home' };
}

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parse(hash);
}

export const go = (hash: string) => { location.hash = hash; };
export const back = () => { if (history.length > 1) history.back(); else go('#/'); };
