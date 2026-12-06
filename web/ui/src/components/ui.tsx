import type { ReactNode } from 'react';

/** The brand tile: the stripe-wave mark on a tiger-orange squircle. */
export function AppTile({ size = 36 }: { size?: number }) {
  return (
    <span className="app-tile shrink-0 rounded-[28%]" style={{ width: size, height: size }} aria-hidden>
      <i className="mark" style={{ width: size * 0.7, height: size * 0.7 }} />
    </span>
  );
}

/** Section heading with a quiet divider. */
export function SectionHead({ title, aside }: { n?: string; title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <h2 className="eyebrow text-muted">{title}</h2>
      <span className="h-px flex-1 bg-[var(--line)]" aria-hidden />
      {aside && <span className="text-xs text-muted">{aside}</span>}
    </div>
  );
}

/** Page header: small accent label over a big friendly heading. */
export function PageHead({ label, title, hint }: { n?: string; label: string; title: string; hint?: string }) {
  return (
    <header className="mb-6">
      <p className="eyebrow mb-1.5 text-accent">{label}</p>
      <h1 className="display display-xl break-words">{title}</h1>
      {hint && <p className="mt-2 text-muted">{hint}</p>}
    </header>
  );
}

/** Label/value tile used for meeting details and totals. */
export function Spec({ k, v, accent }: { k: string; v: ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-surface px-4 py-3">
      <dt className="text-xs font-semibold text-muted">{k}</dt>
      <dd className={`num mt-0.5 text-[1.05rem] font-bold ${accent ? 'text-accent' : ''}`}>{v}</dd>
    </div>
  );
}

/** Waveform-style level meter. `level` is 0..1. */
export function Meter({ level, state }: { level: number; state: 'idle' | 'live' | 'paused' }) {
  const bars = 29;
  return (
    <div className="flex h-16 items-center justify-center gap-[3px]" role="img" aria-label={`Input level ${Math.round(level * 100)} percent`}>
      {Array.from({ length: bars }, (_, i) => {
        const shape = 0.3 + 0.7 * Math.sin((Math.PI * (i + 0.5)) / bars);
        const live = state === 'live';
        const h = live ? 12 + 88 * Math.min(1, level * 1.6) * shape : 12 + 14 * shape;
        return (
          <span
            key={i}
            className={`w-[5px] rounded-full transition-[height] duration-100 ${live ? 'bg-accent' : 'bg-[var(--surface-tertiary)]'}`}
            style={{ height: `${h}%` }}
          />
        );
      })}
    </div>
  );
}
