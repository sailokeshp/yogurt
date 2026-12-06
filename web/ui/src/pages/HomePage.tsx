import { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, SearchField, Skeleton, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { api, type MeetingSummary, type TagCount } from '../lib/api';
import { fmtCount, fmtStamp, fmtTime, groupLabel, minutesFor, pad } from '../lib/format';
import { go } from '../lib/route';
import { PageHead } from '../components/ui';

type Sort = 'new' | 'old' | 'size';

const plain = (md: string) => md.replace(/^#{1,6}\s*/gm, '').replace(/[*]/g, '').replace(/^\s*-\s+/gm, '').replace(/\s+/g, ' ').trim();

export function HomePage() {
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [items, setItems] = useState<MeetingSummary[] | null>(null);
  const [stats, setStats] = useState<{ units: number; words: number; open: number } | null>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.tags().then(setTags).catch(() => {}); }, []);

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      api.list(q, tag)
        .then((r) => {
          if (!live) return;
          setItems(r); setError(null);
          if (!q && !tag) setStats({ units: r.length, words: r.reduce((a, m) => a + m.words, 0), open: r.reduce((a, m) => a + m.tasks_open, 0) });
        })
        .catch((e: Error) => { if (live) setError(e.message); });
    }, q ? 250 : 0);
    return () => { live = false; window.clearTimeout(t); };
  }, [q, tag]);

  // Sequence numbers follow creation order, so unit 001 is the oldest meeting.
  const seq = useMemo(() => {
    const byAge = [...(items ?? [])].sort((a, b) => a.created_at - b.created_at);
    return new Map(byAge.map((m, i) => [m.id, i + 1]));
  }, [items]);

  const groups = useMemo(() => {
    const list = [...(items ?? [])];
    const at = (m: MeetingSummary) => m.updated_at ?? m.created_at;
    if (sort === 'size') return [{ label: 'BY SIZE', rows: list.sort((a, b) => b.words - a.words) }];
    list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (sort === 'new' ? at(b) - at(a) : at(a) - at(b)));
    const out: { label: string; rows: MeetingSummary[] }[] = [];
    for (const m of list) {
      const label = m.pinned ? 'PINNED' : groupLabel(at(m));
      const g = out.find((x) => x.label === label);
      if (g) g.rows.push(m); else out.push({ label, rows: [m] });
    }
    return out;
  }, [items, sort]);

  const filtered = !!(q || tag);

  return (
    <div>
      <PageHead n="01" label="Meeting log" title="Meetings" />

      <dl className="blueprint grid-cols-3" aria-label="Totals">
        {[
          ['Units', stats ? fmtCount(stats.units) : null],
          ['Words', stats ? fmtCount(stats.words) : null],
          ['Open tasks', stats ? fmtCount(stats.open) : null, true],
        ].map(([k, v, accent]) => (
          <div key={String(k)} className="px-3 py-3">
            <dt className="micro text-muted">{k}</dt>
            <dd className={`num display mt-1 text-[clamp(1.6rem,8vw,2.4rem)] ${accent ? 'text-accent' : ''}`}>
              {v ?? <Skeleton className="mt-1 h-7 w-12" />}
            </dd>
          </div>
        ))}
      </dl>

      <SearchField value={q} onChange={setQ} fullWidth className="mt-5" aria-label="Search meetings">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="SEARCH TITLE, NOTES, TRANSCRIPT" className="micro" />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      <div className="mt-3 flex items-center gap-3">
        <span className="micro text-muted">Sort</span>
        <ToggleButtonGroup
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([sort])}
          onSelectionChange={(k) => { const v = [...k][0]; if (v === 'new' || v === 'old' || v === 'size') setSort(v); }}
          aria-label="Sort order"
          className="flex-1"
          fullWidth
        >
          <ToggleButton id="new" className="h-9 flex-1">New</ToggleButton>
          <ToggleButton id="old" className="h-9 flex-1">Old</ToggleButton>
          <ToggleButton id="size" className="h-9 flex-1">Size</ToggleButton>
        </ToggleButtonGroup>
      </div>

      {tags.length > 0 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by tag">
          <Button size="sm" variant="outline" className={!tag ? 'bg-foreground text-background' : ''} onPress={() => setTag('')}>All</Button>
          {tags.map((t) => (
            <Button key={t.tag} size="sm" variant="outline" className={`shrink-0 ${tag === t.tag ? 'bg-foreground text-background' : ''}`} onPress={() => setTag(tag === t.tag ? '' : t.tag)}>
              #{t.tag} <span className="num text-accent">{t.count}</span>
            </Button>
          ))}
        </div>
      )}

      <div className="mt-6">
        {error && <p className="micro border-2 border-accent p-4 text-accent">[ error ] {error}</p>}

        {!error && items === null && [0, 1, 2].map((i) => (
          <Card key={i} className="mb-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-3 h-3 w-1/3" /><Skeleton className="mt-3 h-3 w-full" /></Card>
        ))}

        {groups.map((g) => (
          <section key={g.label} className="mb-6">
            <h2 className="micro mb-2 flex items-center gap-2 font-bold">
              <span className="text-accent">//</span> {g.label}
              <span className="h-px flex-1 bg-foreground" aria-hidden />
              <span className="num text-muted">{pad(g.rows.length, 2)}</span>
            </h2>
            <ul className="grid gap-3">
              {g.rows.map((m) => (
                <li key={m.id}>
                  <a href={`#/m/${m.id}`} className="block outline-offset-4">
                    <Card className="transition-transform active:translate-y-px">
                      <div className="micro flex items-center gap-2 text-muted">
                        <span className="num bg-foreground px-1.5 text-background">№ {pad(seq.get(m.id) ?? 0)}</span>
                        {m.pinned && <span className="font-bold text-accent">[PIN]</span>}
                        <span className="flex-1" />
                        <span className="num">{fmtStamp(m.updated_at ?? m.created_at)} {fmtTime(m.updated_at ?? m.created_at)}</span>
                      </div>
                      <Card.Header className="mt-1">
                        <Card.Title className="text-[1.3rem] break-words">{m.title}</Card.Title>
                        {m.preview && <Card.Description className="line-clamp-2">{plain(m.preview)}</Card.Description>}
                      </Card.Header>
                      <Card.Footer className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Chip size="sm">{fmtCount(m.words)} words</Chip>
                        <Chip size="sm">~{minutesFor(m.words)} min</Chip>
                        {m.tasks_total > 0 && <Chip size="sm" color={m.tasks_open ? 'accent' : 'default'}>{m.tasks_total - m.tasks_open}/{m.tasks_total} tasks</Chip>}
                        {m.updated_at && <Chip size="sm">continued</Chip>}
                        {m.tags.map((t) => <Chip key={t} size="sm">#{t}</Chip>)}
                      </Card.Footer>
                    </Card>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {items?.length === 0 && !error && (
          <div className="border-2 border-dashed border-foreground p-8 text-center">
            <i className="tiger mx-auto mb-4 block size-16" aria-hidden />
            <p className="display display-md">{filtered ? 'No match' : 'No units logged'}</p>
            <p className="micro mt-2 text-muted">{filtered ? 'Adjust the search or tag filter.' : 'Capture your first meeting to start the log.'}</p>
            {!filtered && <Button variant="primary" className="mt-5" onPress={() => go('#/new')}>● Start capture</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
