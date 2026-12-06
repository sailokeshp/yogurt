import { useEffect, useState } from 'react';
import { Button, Card, ToggleButton, ToggleButtonGroup, toast } from '@heroui/react';
import { Display, Moon, Sun } from '@gravity-ui/icons';
import { api } from '../lib/api';
import { inAndroidApp, nativeCall } from '../lib/native';
import type { ThemeChoice } from '../lib/theme';
import { AppTile, PageHead, SectionHead } from '../components/ui';

const SPEC: [string, string][] = [
  ['Version', '3.1'],
  ['Transcription', 'Whisper large-v3-turbo'],
  ['Notes model', 'Gemma 4 26B-A4B'],
  ['Hosted on', 'Cloudflare Workers AI'],
  ['Storage', 'Text only, no audio kept'],
];

export function SettingsPage({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const [battery, setBattery] = useState('Checking battery settings…');
  const [exporting, setExporting] = useState(false);
  const android = inAndroidApp();

  useEffect(() => {
    if (!android) return;
    nativeCall<{ unrestricted: boolean }>('batteryStatus')
      .then((s) => setBattery(s.unrestricted
        ? 'Battery use is unrestricted. Recording is not stopped when the screen turns off.'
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
      <PageHead label="Preferences" title="Settings" />

      <section>
        <SectionHead title="Appearance" aside={theme === 'system' ? 'Follows your device' : undefined} />
        <ToggleButtonGroup
          fullWidth
          className="mt-3"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([theme])}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k === 'system' || k === 'light' || k === 'dark') setTheme(k); }}
          aria-label="Theme"
        >
          <ToggleButton id="system" className="h-12 flex-1"><Display /> Auto</ToggleButton>
          <ToggleButton id="light" className="h-12 flex-1"><ToggleButtonGroup.Separator /><Sun /> Light</ToggleButton>
          <ToggleButton id="dark" className="h-12 flex-1"><ToggleButtonGroup.Separator /><Moon /> Dark</ToggleButton>
        </ToggleButtonGroup>
      </section>

      <section>
        <SectionHead title="Your data" />
        <Card className="mt-3">
          <Card.Header>
            <Card.Title className="text-[1.1rem]">Back up everything</Card.Title>
            <Card.Description>Downloads every meeting, transcript, note, tag and task as one .json file.</Card.Description>
          </Card.Header>
          <Card.Footer><Button variant="secondary" className="rounded-full" isDisabled={exporting} onPress={backup}>{exporting ? 'Exporting…' : 'Export backup'}</Button></Card.Footer>
        </Card>
      </section>

      {android && (
        <section>
          <SectionHead title="Background recording" />
          <Card className="mt-3">
            <Card.Header>
              <Card.Title className="text-[1.1rem]">Keep recording with the screen off</Card.Title>
              <Card.Description>{battery}</Card.Description>
            </Card.Header>
            <Card.Footer><Button variant="secondary" className="rounded-full" onPress={() => nativeCall('openBatterySettings').catch(() => {})}>Open battery settings</Button></Card.Footer>
          </Card>
        </section>
      )}

      <section>
        <SectionHead title="About" />
        <Card className="mt-3">
          <Card.Content className="flex flex-row items-center gap-4">
            <AppTile size={56} />
            <div>
              <p className="text-lg font-extrabold tracking-tight">Tiger Note Taker</p>
              <p className="text-sm text-muted">Record. Transcribe. Decide.</p>
            </div>
          </Card.Content>
          <dl className="mt-1 divide-y divide-[var(--line)]">
            {SPEC.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5 text-sm">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>
    </div>
  );
}
