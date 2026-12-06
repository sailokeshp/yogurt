import { useEffect, useMemo, useState } from 'react';
import { Button, Card, ProgressBar, Label, Skeleton, ToggleButton, ToggleButtonGroup, toast } from '@heroui/react';
import { api, type TaskGroup } from '../lib/api';
import { fmtStamp } from '../lib/format';
import { go } from '../lib/route';
import { PageHead } from '../components/ui';
import { TaskRow } from '../components/TaskRow';

export function TasksPage() {
  const [groups, setGroups] = useState<TaskGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState<'open' | 'all'>('open');

  useEffect(() => {
    let live = true;
    api.tasks().then((g) => live && setGroups(g)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, []);

  const totals = useMemo(() => {
    const all = (groups ?? []).flatMap((g) => g.tasks);
    return { all: all.length, done: all.filter((t) => t.done).length };
  }, [groups]);

  const toggle = async (g: TaskGroup, text: string, value: boolean) => {
    const before = groups;
    setGroups((cur) => cur && cur.map((x) => (x.id === g.id ? { ...x, tasks: x.tasks.map((t) => (t.text === text ? { ...t, done: value } : t)) } : x)));
    try { await api.toggleTask(g.id, text, value); }
    catch (e) { setGroups(before); toast.danger((e as Error).message); }
  };

  const visible = (groups ?? [])
    .map((g) => ({ ...g, rows: g.tasks.filter((t) => show === 'all' || !t.done) }))
    .filter((g) => g.rows.length > 0);

  return (
    <div>
      <PageHead label="Action items" title="Tasks" hint="Follow-ups pulled from your meeting notes." />

      <div className="flex items-center gap-4 rounded-3xl border border-[var(--border)] bg-surface p-4">
        <div className="flex-1">
          {groups === null ? <Skeleton className="h-10 w-full" /> : (
            <ProgressBar value={totals.all ? Math.round((totals.done / totals.all) * 100) : 0} aria-label="All tasks complete">
              <div className="mb-1.5 flex justify-between text-sm font-semibold"><Label>{totals.done} of {totals.all} done</Label><ProgressBar.Output /></div>
              <ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track>
            </ProgressBar>
          )}
        </div>
        <ToggleButtonGroup
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([show])}
          onSelectionChange={(k) => { const v = [...k][0]; if (v === 'open' || v === 'all') setShow(v); }}
          aria-label="Show tasks"
        >
          <ToggleButton id="open" className="h-10">Open</ToggleButton>
          <ToggleButton id="all" className="h-10">All</ToggleButton>
        </ToggleButtonGroup>
      </div>

      <div className="mt-6 grid gap-4">
        {error && <p className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-danger">{error}</p>}
        {!error && groups === null && [0, 1].map((i) => <Card key={i}><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-3 h-4 w-full" /><Skeleton className="mt-2 h-4 w-3/4" /></Card>)}

        {visible.map((g) => (
          <Card key={g.id}>
            <p className="flex items-center justify-between text-xs font-semibold text-muted">
              <span>{fmtStamp(g.at)}</span>
              <span className="num">{g.tasks.filter((x) => x.done).length}/{g.tasks.length}</span>
            </p>
            <Card.Header>
              <a href={`#/m/${g.id}`} className="outline-offset-4 hover:underline"><Card.Title className="text-[1.2rem] break-words">{g.title}</Card.Title></a>
            </Card.Header>
            <ul className="divide-y divide-[var(--line)]">
              {g.rows.map((t) => <li key={t.text}><TaskRow task={t} onToggle={(v) => toggle(g, t.text, v)} /></li>)}
            </ul>
          </Card>
        ))}

        {groups && visible.length === 0 && !error && (
          <div className="rounded-3xl border border-dashed border-[var(--border)] p-10 text-center">
            <p className="text-xl font-extrabold tracking-tight">{totals.all ? 'All caught up' : 'No action items yet'}</p>
            <p className="mt-1 text-muted">{totals.all ? 'Every task is done. Switch to All to review them.' : 'Action items found in your meeting notes appear here.'}</p>
            <Button variant="secondary" className="mt-5 rounded-full" onPress={() => go('#/new')}>Record a meeting</Button>
          </div>
        )}
      </div>
    </div>
  );
}
