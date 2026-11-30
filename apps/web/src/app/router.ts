import { useEffect, useState } from 'react';

export type Route = 'journal' | 'recurring' | 'stats' | 'forecast' | 'settings';

export const ROUTES: readonly Route[] = ['journal', 'stats', 'forecast', 'recurring', 'settings'];

const PATHS: Record<Route, string> = {
  journal: '/',
  recurring: '/recurring',
  stats: '/stats',
  forecast: '/forecast',
  settings: '/settings',
};

/** Hash routing needs no server rewrite rules, so it works from static hosting and from inside the Android shell. */
export function hrefFor(route: Route): string {
  return `#${PATHS[route]}`;
}

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  return ROUTES.find((route) => PATHS[route] === path) ?? 'journal';
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
