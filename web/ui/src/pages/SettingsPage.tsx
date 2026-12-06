import { useEffect, useState } from 'react';
import { Button, Card, ToggleButton, ToggleButtonGroup, toast } from '@heroui/react';
import { api } from '../lib/api';
import { inAndroidApp, nativeCall } from '../lib/native';
import type { ThemeChoice } from '../lib/theme';
import { PageHead, SectionHead } from '../components/ui';

const SPEC: [string, string][] = [
  ['Version', 'Rev 3.0'],
  ['Transcription', 'Whisper large-v3-turbo'],
  ['Notes model', 'Gemma 4 26B-A4B'],
  ['Host', 'Cloudflare Workers AI'],
  ['Storage', 'D1 / text only, no audio kept'],
];

export function SettingsPage({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const [battery, setBattery] = useState('Checking battery settings…');
  const [exporting, setExporting] = useState(false);
  const android = inAndroidApp();

  useEffect(() => {
    if (!android) return;
    nativeCall<{ unrestricted: boolean }>('batteryStatus')
      .then((s) => setBattery(s.unrestricted
        ? 'Battery use is unrestricted. Capture is not stopped when the screen turns off.'
        : 'Set Tiger Note Taker to “Unrestricted” (Samsung: Battery > Background usage limits > Never sleeping apps) so long meetings are not cut off.'))
      .catch(() => setBattery('Battery status is unavailable.'));
  }, [android]);

  const backup = async () => {
    setExporting(true);
    try {
      const { blob, count } = await api.exportAll();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tiger-note-taker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.success(`${count} meeting${count === 1 ? '' : 's'} exported`);
    } catch (e) { toast.danger((e as Error).message); }
    setExporting(false);
  };

  return (
    <div className="grid gap-8">
      <PageHead n="04" label="System" title="System" />

      <section>
        <SectionHead n="04.1" title="Display" aside={theme === 'system' ? 'follows device' : 'manual'} />
        <ToggleButtonGroup
          fullWidth
          className="mt-3"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([theme])}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k === 'system' || k === 'light' || k === 'dark') setTheme(k); }}
          aria-label="Theme"
        >
          <ToggleButton id="system" className="h-12 flex-1">Auto</ToggleButton>
          <ToggleButton id="light" className="h-12 flex-1">Print</ToggleButton>
          <ToggleButton id="dark" className="h-12 flex-1">Terminal</ToggleButton>
        </ToggleButtonGroup>
        <p className="micro mt-2 text-muted">Print = paper and ink. Terminal = phosphor on black.</p>
      </section>

      <section>
        <SectionHead n="04.2" title="Data" />
        <Card className="mt-3">
          <Card.Header>
            <Card.Title className="text-[1.1rem]">Backup everything</Card.Title>
            <Card.Description>Downloads every meeting, transcript, note, tag and task as one .json file. Nothing leaves your device.</Card.Description>
          </Card.Header>
          <Card.Footer><Button variant="outline" isDisabled={exporting} onPress={backup}>{exporting ? 'Exporting…' : '↓ Export backup'}</Button></Card.Footer>
        </Card>
      </section>

      {android && (
        <section>
          <SectionHead n="04.3" title="Background capture" />
          <Card className="mt-3">
            <Card.Header>
              <Card.Title className="text-[1.1rem]">Keep recording with the screen off</Card.Title>
              <Card.Description>{battery}</Card.Description>
            </Card.Header>
            <Card.Footer><Button variant="outline" onPress={() => nativeCall('openBatterySettings').catch(() => {})}>Open battery settings</Button></Card.Footer>
          </Card>
        </section>
      )}

      <section>
        <SectionHead n={android ? '04.4' : '04.3'} title="About" />
        <div className="blueprint mt-3">
          <div className="flex items-center gap-4 p-4">
            <i className="tiger size-14 shrink-0" aria-hidden />
            <div>
              <p className="display display-md">Tiger<sup className="text-[0.55em] align-super">®</sup> Note taker</p>
              <p className="micro mt-1 text-muted">Record. Transcribe. Decide.</p>
            </div>
          </div>
          <dl>
            {SPEC.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-t-2 border-foreground px-4 py-2">
                <dt className="micro text-muted">{k}</dt>
                <dd className="micro text-right font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="px-4 py-3" aria-hidden><div className="barcode" /></div>
        </div>
      </section>
    </div>
  );
}
