import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Label, ListBox, Select, Spinner } from '@heroui/react';
import { api, type ContinueMode, type Style } from '../lib/api';
import { recorder } from '../lib/recorder';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';
import { StylePicker } from '../components/StylePicker';
import { Meter, PageHead, SectionHead } from '../components/ui';

export function RecordPage({ continueId }: { continueId?: string }) {
  const rec = useRecorder();
  const [style, setStyle] = useState<Style>('standard');
  const [mode, setMode] = useState<ContinueMode>('append');
  const [title, setTitle] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    recorder.reset();
    if (!continueId) return;
    let live = true;
    api.get(continueId).then((m) => live && setTitle(m.title)).catch(() => {});
    return () => { live = false; };
  }, [continueId]);

  const active = rec.status === 'recording' || rec.status === 'paused';
  const busy = active || rec.status === 'processing';
  const opts = { style, continueId, mode: continueId ? mode : undefined };

  const state =
    rec.status === 'recording' ? 'RECORDING'
    : rec.status === 'paused' ? 'HOLD'
    : rec.status === 'processing' ? 'PROCESSING'
    : rec.status === 'error' ? 'FAULT' : 'STANDBY';

  const message =
    rec.status === 'recording' ? (rec.engine === 'android' ? 'Screen can lock. Capture continues in the background.' : 'Keep this screen open while capturing.')
    : rec.status === 'paused' ? 'Capture on hold. Resume to continue.'
    : rec.status === 'processing' ? 'Transcribing audio and writing notes.'
    : 'Press start. Audio is transcribed as you speak.';

  return (
    <div>
      <PageHead n="02" label={continueId ? 'Append to unit' : 'Capture'} title={continueId ? 'Continue' : 'Capture'} />

      {continueId && (
        <Alert status="accent" className="mb-5">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Appending to: {title ?? '…'}</Alert.Title>
            <Alert.Description>New audio is added to this meeting. The earlier transcript and notes are kept.</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <section aria-label="Recorder" className="blueprint">
        <div className="flex items-end justify-between px-4 py-3">
          <span className="micro flex items-center gap-2">
            <span className={`size-2.5 ${rec.status === 'recording' ? 'animate-pulse bg-accent' : rec.status === 'paused' ? 'bg-foreground' : 'bg-muted'}`} aria-hidden />
            Status / <b className="text-accent">{state}</b>
          </span>
          <span className="micro text-muted">{rec.engine === 'android' ? 'Engine: android service' : rec.engine === 'web' ? 'Engine: browser' : 'Engine: auto'}</span>
        </div>

        <div className="num px-4 py-2 text-center font-bold tracking-tighter text-[clamp(3.6rem,21vw,7.5rem)] leading-none" aria-live="off">
          {fmtClock(rec.elapsedMs)}
        </div>

        <div className="p-4 pt-1">
          <Meter level={rec.level} state={rec.status === 'recording' ? 'live' : rec.status === 'paused' ? 'paused' : 'idle'} />
        </div>

        <div className="grid grid-cols-1 gap-0.5">
          <Button
            variant="primary"
            aria-label={active ? 'Stop recording' : 'Start recording'}
            isDisabled={rec.status === 'processing'}
            className="h-20 w-full border-0 text-base"
            onPress={() => (active ? recorder.stop() : recorder.start(opts))}
          >
            {rec.status === 'processing' ? <><Spinner color="current" size="sm" /> Processing</> : active ? '■ Stop + process' : '● Start capture'}
          </Button>
          {active && (
            <Button variant="outline" className="h-14 w-full border-0" onPress={() => (rec.status === 'paused' ? recorder.resume() : recorder.pause())}>
              {rec.status === 'paused' ? '▶ Resume' : '❚❚ Hold'}
            </Button>
          )}
        </div>

        <p className="micro px-4 py-3 text-muted" role="status">&gt; {message}</p>
      </section>

      {rec.note && <p className="micro mt-3 border-2 border-accent p-3 text-accent">[ note ] {rec.note}</p>}

      {rec.error && (
        <Alert status="danger" className="mt-4">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Fault</Alert.Title>
            <Alert.Description>{rec.error}</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="outline" onPress={() => recorder.reset()}>Dismiss</Button>
        </Alert>
      )}

      {rec.text && (
        <Card variant="secondary" className="mt-4 max-h-64 overflow-y-auto">
          <p className="micro font-bold">Live transcript <span className="animate-pulse text-accent">▌</span></p>
          <Card.Content className="leading-relaxed">{rec.text}</Card.Content>
        </Card>
      )}

      <div className="mt-8">
        <SectionHead n="02.1" title="Options" />
        <div className="mt-4 grid gap-4">
          {continueId && (
            <Select fullWidth isDisabled={busy} value={mode} onChange={(k) => k && setMode(k as ContinueMode)} aria-label="New notes">
              <Label className="micro mb-1 block font-bold">New notes</Label>
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="append" textValue="Add an update section"><b className="uppercase">Update section</b> <span className="text-muted">/ keeps earlier notes</span><ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="rewrite" textValue="Rewrite all notes"><b className="uppercase">Rewrite all</b> <span className="text-muted">/ from everything</span><ListBox.ItemIndicator /></ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>
          )}
          <StylePicker label="Notes style" value={style} onChange={setStyle} isDisabled={busy} />
          <div className="micro flex items-center gap-3 text-muted"><span className="h-0.5 flex-1 bg-foreground" /> or <span className="h-0.5 flex-1 bg-foreground" /></div>
          <input
            ref={file}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) recorder.uploadFile(f, opts);
            }}
          />
          <Button variant="outline" fullWidth isDisabled={busy} onPress={() => file.current?.click()}>↑ Upload audio file</Button>
        </div>
      </div>
    </div>
  );
}
