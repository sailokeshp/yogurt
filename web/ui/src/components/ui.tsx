import type { ReactNode } from 'react';

/** Numbered section heading with a heavy rule, e.g. "02  CAPTURE". */
export function SectionHead({ n, title, aside }: { n: string; title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 border-b-2 border-foreground pb-1.5">
      <span className="micro text-accent">{n}</span>
      <h2 className="micro flex-1 font-bold">{title}</h2>
      {aside && <span className="micro text-muted">{aside}</span>}
    </div>
  );
}

/** Page header: tiny index line over a huge heading. */
export function PageHead({ n, label, title, size = 'xl' }: { n: string; label: string; title: string; size?: 'xl' | 'lg' }) {
  return (
    <header className="mb-5">
      <p className="micro mb-2 flex items-center gap-2 text-muted">
        <span className="bg-foreground px-1.5 py-0.5 text-background">{n}</span>
        <span>{label}</span>
        <span className="h-0.5 flex-1 bg-foreground" aria-hidden />
      </p>
      <h1 className={`display ${size === 'xl' ? 'display-xl' : 'display-lg'} break-words`}>{title}</h1>
    </header>
  );
}

/** Key/value cell used in spec grids. */
export function Spec({ k, v, accent }: { k: string; v: ReactNode; accent?: boolean }) {
  return (
    <div className="px-3 py-2.5">
      <dt className="micro text-muted">{k}</dt>
      <dd className={`num mt-0.5 text-[0.95rem] font-bold ${accent ? 'text-accent' : ''}`}>{v}</dd>
    </div>
  );
}

/** Segmented level meter. `level` is 0..1. */
export function Meter({ level, state }: { level: number; state: 'idle' | 'live' | 'paused' }) {
  const cells = 24;
  const lit = state === 'live' ? Math.round(Math.min(1, level * 1.25) * cells) : 0;
  return (
    <div className="grid grid-cols-[repeat(24,1fr)] gap-0.5 border-2 border-foreground bg-foreground" role="img" aria-label={`Input level ${Math.round(level * 100)} percent`}>
      {Array.from({ length: cells }, (_, i) => (
        <span key={i} className={`meter-cell ${i < lit ? 'on' : state === 'paused' ? 'idle' : ''}`} />
      ))}
    </div>
  );
}
