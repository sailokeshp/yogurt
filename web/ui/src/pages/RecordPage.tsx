import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Label, ListBox, Select, Spinner } from '@heroui/react';
import { FileArrowUp, Microphone, Pause, Play, StopFill } from '@gravity-ui/icons';
import { api, type ContinueMode, type Style } from '../lib/api';
import type { AudioSource } from '../lib/recorder';
import { recorder } from '../lib/recorder';
import { useRecorder } from '../lib/useRecorder';
import { fmtClock } from '../lib/format';
import { StylePicker } from '../components/StylePicker';
import { Meter, PageHead } from '../components/ui';

export function RecordPage({ continueId }: { continueId?: string }) {
  const rec = useRecorder();
  const [style, setStyle] = useState<Style>('standard');
  const [mode, setMode] = useState<ContinueMode>('append');
  const [title, setTitle] = useState<string | null>(null);
  const canMeeting = recorder.canCaptureMeetingAudio;
  const [source, setSource] = useState<AudioSource>(() => {
    try { return localStorage.getItem('source') === 'meeting' ? 'meeting' : 'mic'; } catch { return 'mic'; }
  });
  const pickSource = (v: AudioSource) => {
    setSource(v);
    try { localStorage.setItem('source', v); } catch { /* storage may be blocked */ }
  };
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
  const opts = { style, continueId, mode: continueId ? mode : undefined, source: canMeeting ? source : 'mic' as AudioSource };

  const message =
    rec.status === 'recording' ? (rec.engine === 'android' ? 'Recording. You can lock the screen or switch apps.' : 'Recording. Keep this screen open.')
    : rec.status === 'paused' ? 'Paused. Tap resume to keep going.'
    : rec.status === 'processing' ? 'Transcribing and writing your notes…'
    : 'Tap the button to start recording.';

  return (
    <div>
      <PageHead label={continueId ? 'Add to a meeting' : 'New recording'} title={continueId ? 'Continue meeting' : 'Record'} />

      {continueId && (
        <Alert status="accent" className="mb-4">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{title ?? 'Loading…'}</Alert.Title>
            <Alert.Description>New audio is added to this meeting. Your earlier transcript and notes are kept.</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <section aria-label="Recorder" className="flex flex-col items-center gap-4 text-center">
        <div className="relative mt-2 grid size-56 place-items-center" style={{ ['--level' as string]: rec.level }}>
          <div className={`level-ring ${rec.status === 'recording' ? 'on' : ''}`} />
          <div className={`level-ring inner ${rec.status === 'recording' ? 'on' : ''}`} />
          <Button
            isIconOnly
            aria-label={active ? 'Stop recording' : 'Start recording'}
            isDisabled={rec.status === 'processing'}
            className="relative size-36 rounded-full shadow-[0_24px_50px_-18px_var(--glow)] [&_svg]:size-14"
            onPress={() => (active ? recorder.stop() : recorder.start(opts))}
          >
            {rec.status === 'processing' ? <Spinner color="current" size="lg" /> : active ? <StopFill /> : <Microphone />}
          </Button>
        </div>

        <div className="num mono text-[clamp(2.8rem,15vw,4.2rem)] leading-none font-bold tracking-tight" aria-live="off">{fmtClock(rec.elapsedMs)}</div>

        <div className="w-full max-w-xs">
          <Meter level={rec.level} state={rec.status === 'recording' ? 'live' : rec.status === 'paused' ? 'paused' : 'idle'} />
        </div>

        {active && (
          <Button variant="secondary" className="rounded-full" onPress={() => (rec.status === 'paused' ? recorder.resume() : recorder.pause())}>
            {rec.status === 'paused' ? <Play /> : <Pause />}
            {rec.status === 'paused' ? 'Resume' : 'Pause'}
          </Button>
        )}

        <p className="min-h-6 text-muted" role="status">{message}</p>
        {rec.note && <p className="max-w-sm rounded-2xl bg-accent/10 px-4 py-2 text-sm text-accent">{rec.note}</p>}
      </section>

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
        <Card variant="secondary" className="mt-5 max-h-64 overflow-y-auto">
          <Card.Header><Card.Title className="text-sm text-muted">Live transcript</Card.Title></Card.Header>
          <Card.Content className="leading-relaxed">{rec.text}</Card.Content>
        </Card>
      )}

      <Card className="mt-6">
        <Card.Content className="grid gap-4">
          {continueId && (
            <Select fullWidth isDisabled={busy} value={mode} onChange={(k) => k && setMode(k as ContinueMode)} aria-label="New notes">
              <Label className="mb-1 block text-sm font-semibold">New notes</Label>
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="append" textValue="Add an update section"><span className="font-semibold">Add an update section</span> <span className="text-muted">· keeps earlier notes</span><ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="rewrite" textValue="Rewrite all notes"><span className="font-semibold">Rewrite all notes</span> <span className="text-muted">· from everything</span><ListBox.ItemIndicator /></ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>
          )}
          {canMeeting && (
            <div>
              <Select fullWidth isDisabled={busy} value={source} onChange={(k) => k && pickSource(k as AudioSource)} aria-label="Audio source">
                <Label className="mb-1 block text-sm font-semibold">Audio source</Label>
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="mic" textValue="Microphone only"><span className="font-semibold">Microphone only</span> <span className="text-muted">· just your voice</span><ListBox.ItemIndicator /></ListBox.Item>
                    <ListBox.Item id="meeting" textValue="Microphone and meeting audio"><span className="font-semibold">Mic + meeting audio</span> <span className="text-muted">· works with headphones</span><ListBox.ItemIndicator /></ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>
              {source === 'meeting' && (
                <p className="mt-2 rounded-2xl bg-accent/10 px-4 py-3 text-sm leading-relaxed">
                  When you press start, choose <b>the meeting’s browser tab</b> and tick <b>Share tab audio</b>. For the Teams or Zoom desktop app on Windows, choose <b>Entire screen</b> and tick <b>Share system audio</b>. Only the sound is used. The picture is never recorded or uploaded.
                </p>
              )}
            </div>
          )}
          <StylePicker label="Notes style" value={style} onChange={setStyle} isDisabled={busy} />
          <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-[var(--line)]" /> or <span className="h-px flex-1 bg-[var(--line)]" /></div>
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
          <Button variant="secondary" fullWidth className="rounded-full" isDisabled={busy} onPress={() => file.current?.click()}>
            <FileArrowUp /> Upload an audio file
          </Button>
        </Card.Content>
      </Card>
    </div>
  );
}
