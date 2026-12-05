import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Label, ListBox, Select, Spinner } from '@heroui/react';
import { FileArrowUp, Microphone, Pause, Play, StopFill } from '@gravity-ui/icons';
import { api, type ContinueMode, type Style } from '../lib/api';
import { recorder } from '../lib/recorder';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';
import { StylePicker } from '../components/StylePicker';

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

  const statusText =
    rec.status === 'recording' ? (rec.engine === 'android' ? 'Recording. You can lock the screen or switch apps.' : 'Recording. Keep this screen open.')
    : rec.status === 'paused' ? 'Paused. Tap Resume to keep going.'
    : rec.status === 'processing' ? 'Transcribing and writing notes…'
    : 'Tap to start recording';

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">{continueId ? 'Continue meeting' : 'New meeting'}</h1>

      {continueId && (
        <Alert status="accent" className="mt-4">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{title ?? 'Loading…'}</Alert.Title>
            <Alert.Description>
              Record or upload more. It is added to this meeting, and your earlier transcript and notes are kept.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <div className="mt-8 flex flex-col items-center gap-5 text-center">
        <div className="relative grid size-60 place-items-center" style={{ ['--level' as string]: rec.level }}>
          <div className={`level-ring ${rec.status === 'recording' ? 'on' : ''}`} />
          <div className={`level-ring inner ${rec.status === 'recording' ? 'on' : ''}`} />
          <Button
            isIconOnly
            aria-label={active ? 'Stop recording' : 'Start recording'}
            isDisabled={rec.status === 'processing'}
            className="relative size-36 rounded-full shadow-2xl shadow-accent/30 [&_svg]:size-14"
            onPress={() => (active ? recorder.stop() : recorder.start(opts))}
          >
            {rec.status === 'processing' ? <Spinner color="current" size="lg" /> : active ? <StopFill /> : <Microphone />}
          </Button>
        </div>

        <div className="text-5xl font-bold tabular-nums tracking-tight" aria-live="off">{fmtClock(rec.elapsedMs)}</div>

        {active && (
          <Button variant="secondary" onPress={() => (rec.status === 'paused' ? recorder.resume() : recorder.pause())}>
            {rec.status === 'paused' ? <Play /> : <Pause />}
            {rec.status === 'paused' ? 'Resume' : 'Pause'}
          </Button>
        )}

        <p className="min-h-6 text-muted" role="status">{statusText}</p>
        {rec.note && <p className="max-w-sm text-sm text-warning">{rec.note}</p>}
      </div>

      {rec.error && (
        <Alert status="danger" className="mt-4">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Something went wrong</Alert.Title>
            <Alert.Description>{rec.error}</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="tertiary" onPress={() => recorder.reset()}>Dismiss</Button>
        </Alert>
      )}

      {rec.text && (
        <Card variant="secondary" className="mt-4 max-h-60 overflow-y-auto">
          <Card.Header><Card.Title className="text-sm text-muted">Live transcript</Card.Title></Card.Header>
          <Card.Content className="text-[0.95rem] leading-relaxed">{rec.text}</Card.Content>
        </Card>
      )}

      <Card className="mt-6">
        <Card.Content className="grid gap-4">
          {continueId && (
            <Select fullWidth isDisabled={busy} value={mode} onChange={(k) => k && setMode(k as ContinueMode)} aria-label="New notes">
              <Label>New notes</Label>
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="append" textValue="Add an update section">
                    Add an update section <span className="text-muted">· keeps earlier notes</span><ListBox.ItemIndicator />
                  </ListBox.Item>
                  <ListBox.Item id="rewrite" textValue="Rewrite all notes">
                    Rewrite all notes <span className="text-muted">· from everything</span><ListBox.ItemIndicator />
                  </ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>
          )}
          <StylePicker label="Notes style" value={style} onChange={setStyle} isDisabled={busy} />
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-separator" /> or <span className="h-px flex-1 bg-separator" />
          </div>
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
          <Button variant="secondary" fullWidth isDisabled={busy} onPress={() => file.current?.click()}>
            <FileArrowUp /> Upload an audio file
          </Button>
        </Card.Content>
      </Card>
    </div>
  );
}
