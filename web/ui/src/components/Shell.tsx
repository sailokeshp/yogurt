import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ChevronLeft, Gear, ListCheck, ListUl, Microphone } from '@gravity-ui/icons';
import { back, go, type Route } from '../lib/route';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';
import { AppTile } from './ui';

const NAV = [
  { name: 'home', href: '#/', label: 'Meetings', Icon: ListUl },
  { name: 'new', href: '#/new', label: 'Record', Icon: Microphone },
  { name: 'tasks', href: '#/tasks', label: 'Tasks', Icon: ListCheck },
  { name: 'settings', href: '#/settings', label: 'Settings', Icon: Gear },
] as const;

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const rec = useRecorder();
  const sub = route.name === 'meeting' || route.name === 'add';
  const activeTab = route.name === 'add' ? 'new' : route.name === 'meeting' ? 'home' : route.name;
  const busy = rec.status === 'recording' || rec.status === 'paused' || rec.status === 'processing';

  return (
    <div className="wash flex min-h-dvh flex-col">
      <button
        type="button"
        className="sr-only z-[100] rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        onClick={() => document.getElementById('main')?.focus()}
      >
        Skip to content
      </button>

      <header className="sticky top-0 z-20 bg-background/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-2 px-4">
          {sub && (
            <Button isIconOnly variant="ghost" aria-label="Back" onPress={back} className="-ml-2 rounded-full">
              <ChevronLeft />
            </Button>
          )}
          <AppTile size={36} />
          <div className="leading-tight">
            <div className="text-[1.05rem] font-extrabold tracking-tight">Tiger Note Taker</div>
            <div className="text-xs text-muted">Meetings, in writing.</div>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-40 outline-none print:p-0">
        {children}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 flex flex-col items-center gap-2 px-3 print:hidden">
        {busy && route.name !== 'new' && route.name !== 'add' && (
          <Button size="sm" variant="primary" className="pointer-events-auto rounded-full" onPress={() => go('#/new')}>
            <span className={`size-2 rounded-full bg-current ${rec.status === 'recording' ? 'animate-pulse' : ''}`} />
            {rec.status === 'processing' ? 'Writing notes…' : `${rec.status === 'paused' ? 'Paused' : 'Recording'} ${fmtClock(rec.elapsedMs)}`}
          </Button>
        )}
        <nav
          aria-label="Main"
          className="pointer-events-auto grid w-full max-w-md grid-cols-4 gap-1 rounded-[1.75rem] border border-[var(--border)] bg-surface/85 p-1.5 shadow-[0_18px_40px_-18px_rgba(27,23,19,0.35)] backdrop-blur-xl"
        >
          {NAV.map(({ name, href, label, Icon }) => {
            const active = activeTab === name;
            return (
              <Button
                key={name}
                variant="ghost"
                aria-current={active ? 'page' : undefined}
                onPress={() => go(href)}
                className={`h-14 w-full flex-col gap-0.5 rounded-[1.3rem] px-1 text-[0.7rem] ${active ? 'bg-accent text-accent-foreground hover:bg-accent' : 'text-muted'}`}
              >
                <Icon className="size-5" />
                <span>{label}</span>
              </Button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
