import { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, SearchField, Skeleton, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { api, type MeetingSummary, type TagCount } from '../lib/api';
import { fmtCount, groupLabel, minutesFor } from '../lib/format';
import { go } from '../lib/route';
import { PageHead } from '../components/ui';
import { Microphone, Pin } from '@gravity-ui/icons';

type Sort = 'new' | 'old' | 'size';

const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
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

  const groups = useMemo(() => {
    const list = [...(items ?? [])];
    const at = (m: MeetingSummary) => m.updated_at ?? m.created_at;
    if (sort === 'size') return [{ label: 'Largest first', rows: list.sort((a, b) => b.words - a.words) }];
    list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (sort === 'new' ? at(b) - at(a) : at(a) - at(b)));
    const out: { label: string; rows: MeetingSummary[] }[] = [];
    for (const m of list) {
      const label = m.pinned ? 'Pinned' : groupLabel(at(m));
      const g = out.find((x) => x.label === label);
      if (g) g.rows.push(m); else out.push({ label, rows: [m] });
    }
    return out;
  }, [items, sort]);

  const filtered = !!(q || tag);

  return (
    <div>
      <PageHead label="Your library" title="Meetings" hint="Recordings, transcripts, notes and tasks in one place." />

      <dl className="grid grid-cols-3 gap-3" aria-label="Totals">
        {[
          ['Meetings', stats ? fmtCount(stats.units) : null],
          ['Words', stats ? fmtCount(stats.words) : null],
          ['Open tasks', stats ? fmtCount(stats.open) : null, true],
        ].map(([k, v, accent]) => (
          <div key={String(k)} className="rounded-[1.4rem] border border-[var(--border)] bg-surface px-4 py-3.5">
            <dt className="text-xs font-semibold text-muted">{k}</dt>
            <dd className={`num mt-1 text-[clamp(1.5rem,7.5vw,2rem)] leading-none font-extrabold tracking-tight ${accent ? 'text-accent' : ''}`}>
              {v ?? <Skeleton className="mt-1 h-7 w-12" />}
            </dd>
          </div>
        ))}
      </dl>

      <SearchField value={q} onChange={setQ} fullWidth className="mt-5" aria-label="Search meetings">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Search meetings, notes, transcripts" />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      <div className="mt-3 flex items-center gap-3">
        <span className="text-sm font-semibold text-muted">Sort</span>
        <ToggleButtonGroup
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([sort])}
          onSelectionChange={(k) => { const v = [...k][0]; if (v === 'new' || v === 'old' || v === 'size') setSort(v); }}
          aria-label="Sort order"
          className="flex-1"
          fullWidth
        >
          <ToggleButton id="new" className="h-9 flex-1">Newest</ToggleButton>
          <ToggleButton id="old" className="h-9 flex-1">Oldest</ToggleButton>
          <ToggleButton id="size" className="h-9 flex-1">Longest</ToggleButton>
        </ToggleButtonGroup>
      </div>

      {tags.length > 0 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by tag">
          <Button size="sm" variant={!tag ? 'primary' : 'secondary'} className="rounded-full" onPress={() => setTag('')}>All</Button>
          {tags.map((t) => (
            <Button key={t.tag} size="sm" variant={tag === t.tag ? 'primary' : 'secondary'} className="shrink-0 rounded-full" onPress={() => setTag(tag === t.tag ? '' : t.tag)}>
              #{t.tag} <span className="num opacity-70">{t.count}</span>
            </Button>
          ))}
        </div>
      )}

      <div className="mt-6">
        {error && <p className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-danger">{error}</p>}

        {!error && items === null && [0, 1, 2].map((i) => (
          <Card key={i} className="mb-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-3 h-3 w-1/3" /><Skeleton className="mt-3 h-3 w-full" /></Card>
        ))}

        {groups.map((g) => (
          <section key={g.label} className="mb-6">
            <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-muted">
              {g.label === 'Pinned' && <Pin className="size-4 text-accent" />}
              {g.label}
              <span className="h-px flex-1 bg-[var(--line)]" aria-hidden />
              <span className="num text-xs">{g.rows.length}</span>
            </h2>
            <ul className="grid gap-3">
              {g.rows.map((m) => (
                <li key={m.id}>
                  <a href={`#/m/${m.id}`} className="block outline-offset-4">
                    <Card className="transition-transform active:scale-[0.99]">
                      <Card.Header>
                        <Card.Title className="text-[1.15rem] break-words">{m.title}</Card.Title>
                        {m.preview && <Card.Description className="line-clamp-2">{plain(m.preview)}</Card.Description>}
                      </Card.Header>
                      <Card.Footer className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Chip size="sm" color="accent" variant="soft">{when(m.updated_at ?? m.created_at)}</Chip>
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
          <div className="rounded-3xl border border-dashed border-[var(--border)] p-10 text-center">
            <span className="app-tile mx-auto mb-4 size-16 rounded-[28%]"><i className="mark size-11" aria-hidden /></span>
            <p className="text-xl font-extrabold tracking-tight">{filtered ? 'Nothing matches' : 'No meetings yet'}</p>
            <p className="mt-1 text-muted">{filtered ? 'Try a different search or tag.' : 'Record your first meeting to start your library.'}</p>
            {!filtered && <Button className="mt-5 rounded-full" onPress={() => go('#/new')}><Microphone /> Start recording</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
