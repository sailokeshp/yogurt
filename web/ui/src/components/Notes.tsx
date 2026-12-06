import type { ReactNode } from 'react';

// Tiny, safe renderer for the Markdown-ish notes the model writes (headings, bullets, **bold**).
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i} className="font-bold">{part}</strong> : part));
}

export function Notes({ text }: { text: string }) {
  if (!text.trim()) {
    return <p className="py-6 text-center text-muted">No notes yet. Pick a style above and tap Rewrite.</p>;
  }
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    out.push(
      <ul key={`ul${out.length}`} className="my-2 space-y-2">
        {bullets.map((b, i) => (
          <li key={i} className="flex gap-3"><span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden /><span>{inline(b)}</span></li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const bullet = line.match(/^[-*]\s+(.*)/);
    if (bullet) { bullets.push(bullet[1]); continue; }
    flush();
    const heading = line.match(/^(#{1,6})\s+(.*)/);
    if (heading) {
      const major = heading[1].length <= 2;
      out.push(
        <h3
          key={`h${out.length}`}
          className={major
            ? 'eyebrow mt-6 mb-2 text-accent first:mt-0'
            : 'mt-4 mb-1 text-sm font-bold text-muted'}
        >
          {heading[2]}
        </h3>,
      );
    } else if (line) {
      out.push(<p key={`p${out.length}`} className="my-2 max-w-[68ch] leading-relaxed">{inline(line)}</p>);
    }
  }
  flush();
  return <div>{out}</div>;
}
