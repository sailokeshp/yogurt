import { useEffect, useState } from 'react';
import { Button, Card, Chip, SearchField, Skeleton } from '@heroui/react';
import { Microphone } from '@gravity-ui/icons';
import { api, type MeetingSummary } from '../lib/api';
import { fmtDate } from '../lib/format';
import { go } from '../lib/route';

const plain = (md: string) => md.replace(/[#*]/g, '').replace(/^\s*-\s+/gm, '').replace(/\s+/g, ' ').trim();

export function HomePage() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<MeetingSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      api.list(q)
        .then((r) => { if (live) { setItems(r); setError(null); } })
        .catch((e: Error) => { if (live) setError(e.message); });
    }, q ? 250 : 0);
    return () => { live = false; window.clearTimeout(t); };
  }, [q]);

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">Meetings</h1>
      <p className="mt-1 text-muted">Your recordings, transcripts and notes.</p>

      <SearchField value={q} onChange={setQ} fullWidth className="mt-5" aria-label="Search meetings">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Search meetings" />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      <div className="mt-5 grid gap-3">
        {error && <p className="py-10 text-center text-danger">{error}</p>}

        {!error && items === null && [0, 1, 2].map((i) => (
          <Card key={i}>
            <Skeleton className="h-5 w-2/3 rounded-lg" />
            <Skeleton className="mt-3 h-4 w-1/3 rounded-lg" />
            <Skeleton className="mt-3 h-4 w-full rounded-lg" />
          </Card>
        ))}

        {items?.map((m) => (
          <a key={m.id} href={`#/m/${m.id}`} className="block rounded-[calc(var(--radius)*1.5)] outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Card className="transition-transform active:scale-[0.985]">
              <Card.Header>
                <Card.Title className="text-base">{m.title}</Card.Title>
                {m.preview && <Card.Description className="line-clamp-2">{plain(m.preview)}</Card.Description>}
              </Card.Header>
              <Card.Footer className="flex flex-wrap gap-2">
                <Chip size="sm" color="accent" variant="soft">{fmtDate(m.created_at)}</Chip>
                {m.updated_at && <Chip size="sm" variant="secondary">Continued {fmtDate(m.updated_at)}</Chip>}
              </Card.Footer>
            </Card>
          </a>
        ))}

        {items?.length === 0 && !error && (
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <i className="tiger size-20 text-accent" aria-hidden />
            <p className="text-muted">{q ? 'No meetings match your search.' : 'No meetings yet.'}</p>
            {!q && (
              <Button onPress={() => go('#/new')}>
                <Microphone /> Record your first meeting
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
