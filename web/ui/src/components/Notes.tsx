import type { ReactNode } from 'react';

// Tiny, safe renderer for the Markdown-ish notes the model writes (headings, bullets, **bold**).
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? <strong key={i} className="font-semibold text-foreground">{part}</strong> : part,
  );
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
      <ul key={`ul${out.length}`} className="my-2 list-disc space-y-1.5 pl-5 marker:text-accent">
        {bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}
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
      const update = /^update\b/i.test(heading[2]);
      out.push(
        <h3
          key={`h${out.length}`}
          className={
            heading[1].length <= 2
              ? `mt-7 mb-2 text-xs font-bold tracking-widest uppercase ${update ? 'text-foreground' : 'text-accent'}`
              : 'mt-4 mb-1 text-sm font-semibold text-muted'
          }
        >
          {heading[2]}
        </h3>,
      );
    } else if (line) {
      out.push(<p key={`p${out.length}`} className="my-2 leading-relaxed">{inline(line)}</p>);
    }
  }
  flush();
  return <div className="text-[0.97rem]">{out}</div>;
}
