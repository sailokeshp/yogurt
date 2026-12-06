import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { back, go, type Route } from '../lib/route';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';

const NAV = [
  { name: 'home', href: '#/', n: '01', label: 'Log' },
  { name: 'new', href: '#/new', n: '02', label: 'Rec' },
  { name: 'tasks', href: '#/tasks', n: '03', label: 'Tasks' },
  { name: 'settings', href: '#/settings', n: '04', label: 'Sys' },
] as const;

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const rec = useRecorder();
  const sub = route.name === 'meeting' || route.name === 'add';
  const activeTab = route.name === 'add' ? 'new' : route.name === 'meeting' ? 'home' : route.name;
  const busy = rec.status === 'recording' || rec.status === 'paused' || rec.status === 'processing';

  return (
    <div className="flex min-h-dvh flex-col">
      <button
        type="button"
        className="micro sr-only z-[100] bg-accent px-3 py-2 font-bold text-accent-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        onClick={() => document.getElementById('main')?.focus()}
      >
        Skip to content
      </button>

      <header className="sticky top-0 z-20 border-b-2 border-foreground bg-background pt-[env(safe-area-inset-top)] print:hidden">
        <div className="mx-auto flex max-w-3xl items-stretch">
          {sub && (
            <Button variant="ghost" aria-label="Back" onPress={back} className="h-auto min-w-12 border-0 border-r-2 !border-foreground px-3">
              &lt;&lt;
            </Button>
          )}
          <div className="flex flex-1 items-center gap-3 px-4 py-2.5">
            <i className="tiger size-9 shrink-0" aria-hidden />
            <div className="leading-none">
              <div className="display display-md">Tiger<sup className="text-[0.55em] align-super">®</sup></div>
              <div className="micro mt-1 text-muted">Note taker / Rev 3.0</div>
            </div>
          </div>
          <div className="micro hidden items-center gap-2 border-l-2 border-foreground px-4 sm:flex">
            <span className={`size-2 bg-accent ${rec.status === 'recording' ? 'animate-pulse' : ''}`} aria-hidden />
            {rec.status === 'recording' ? 'Rec' : rec.status === 'paused' ? 'Hold' : rec.status === 'processing' ? 'Busy' : 'Ready'}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-36 outline-none print:p-0">
        {children}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 print:hidden">
        {busy && route.name !== 'new' && route.name !== 'add' && (
          <Button variant="primary" fullWidth onPress={() => go('#/new')} className="h-11 border-0 border-t-2 !border-foreground">
            <span className={`mr-2 inline-block size-2 bg-current ${rec.status === 'recording' ? 'animate-pulse' : ''}`} />
            {rec.status === 'processing' ? 'Writing notes' : rec.status === 'paused' ? 'Paused' : 'Recording'}
            <span className="num ml-2">{fmtClock(rec.elapsedMs)}</span>
            <span className="ml-2">&gt;&gt;&gt;</span>
          </Button>
        )}
        <nav aria-label="Main" className="border-t-2 border-foreground bg-background pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto grid max-w-3xl grid-cols-4">
            {NAV.map(({ name, href, n, label }, i) => {
              const active = activeTab === name;
              return (
                <Button
                  key={name}
                  variant="ghost"
                  aria-current={active ? 'page' : undefined}
                  onPress={() => go(href)}
                  className={`h-16 w-full flex-col gap-0 rounded-none border-0 ${i > 0 ? 'border-l-2 !border-foreground' : ''} ${active ? 'bg-foreground text-background hover:bg-foreground' : ''}`}
                >
                  <span className={`micro ${active ? 'text-accent' : 'text-muted'}`}>{n}</span>
                  <span>{label}</span>
                </Button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
