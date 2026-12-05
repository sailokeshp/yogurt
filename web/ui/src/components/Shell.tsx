import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ChevronLeft, Gear, ListUl, Microphone } from '@gravity-ui/icons';
import { back, go, type Route } from '../lib/route';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';

const NAV = [
  { name: 'home', href: '#/', label: 'Meetings', Icon: ListUl },
  { name: 'new', href: '#/new', label: 'Record', Icon: Microphone },
  { name: 'settings', href: '#/settings', label: 'Settings', Icon: Gear },
] as const;

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const rec = useRecorder();
  const sub = route.name === 'meeting' || route.name === 'add';
  const activeTab = route.name === 'add' ? 'new' : route.name === 'meeting' ? 'home' : route.name;
  const recording = rec.status === 'recording' || rec.status === 'paused' || rec.status === 'processing';

  return (
    <div className="wash min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-separator/60 bg-background/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-1 px-3">
          {sub && (
            <Button isIconOnly variant="ghost" aria-label="Back" onPress={back} className="-ml-1">
              <ChevronLeft />
            </Button>
          )}
          <div className="flex items-center gap-2 px-1">
            <i className="tiger size-7 text-accent" aria-hidden />
            <span className="text-[1.05rem] font-bold tracking-tight">Tiger Note Taker</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5 pb-40">{children}</main>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(14px+env(safe-area-inset-bottom))] z-30 flex flex-col items-center gap-2">
        {recording && route.name !== 'new' && route.name !== 'add' && (
          <Button
            size="sm"
            variant="secondary"
            className="pointer-events-auto rounded-full shadow-overlay"
            onPress={() => go('#/new')}
          >
            <span className={`size-2 rounded-full bg-danger ${rec.status === 'recording' ? 'animate-pulse' : ''}`} />
            {rec.status === 'processing' ? 'Writing notes…' : `${rec.status === 'paused' ? 'Paused' : 'Recording'} ${fmtClock(rec.elapsedMs)}`}
          </Button>
        )}
        <nav
          aria-label="Main"
          className="pointer-events-auto flex gap-1 rounded-full border border-border bg-overlay/80 p-1.5 shadow-overlay backdrop-blur-xl"
        >
          {NAV.map(({ name, href, label, Icon }) => (
            <Button
              key={name}
              variant={activeTab === name ? 'primary' : 'ghost'}
              className="gap-1.5 rounded-full px-4"
              aria-current={activeTab === name ? 'page' : undefined}
              onPress={() => go(href)}
            >
              <Icon />
              {label}
            </Button>
          ))}
        </nav>
      </div>
    </div>
  );
}
