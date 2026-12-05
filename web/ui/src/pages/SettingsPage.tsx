import { useEffect, useState } from 'react';
import { Button, Card, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { Display, Moon, Sun } from '@gravity-ui/icons';
import { inAndroidApp, nativeCall } from '../lib/native';
import type { ThemeChoice } from '../lib/theme';

export function SettingsPage({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const [battery, setBattery] = useState<string>('Checking battery settings…');
  const android = inAndroidApp();

  useEffect(() => {
    if (!android) return;
    nativeCall<{ unrestricted: boolean }>('batteryStatus')
      .then((s) => setBattery(s.unrestricted
        ? 'Battery use is unrestricted. Recording will not be stopped when the screen turns off.'
        : 'Set Tiger Note Taker to “Unrestricted” (Samsung: Battery > Background usage limits > Never sleeping apps) so long meetings are not cut off.'))
      .catch(() => setBattery('Battery status is unavailable.'));
  }, [android]);

  return (
    <div className="grid gap-6">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>

      <section>
        <h2 className="mb-2 text-xs font-bold tracking-widest text-muted uppercase">Appearance</h2>
        <ToggleButtonGroup
          fullWidth
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([theme])}
          onSelectionChange={(keys) => {
            const k = [...keys][0];
            if (k === 'system' || k === 'light' || k === 'dark') setTheme(k);
          }}
          aria-label="Theme"
        >
          <ToggleButton id="system" className="flex-1 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"><Display /> System</ToggleButton>
          <ToggleButton id="light" className="flex-1 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"><ToggleButtonGroup.Separator /><Sun /> Light</ToggleButton>
          <ToggleButton id="dark" className="flex-1 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"><ToggleButtonGroup.Separator /><Moon /> Dark</ToggleButton>
        </ToggleButtonGroup>
      </section>

      {android && (
        <section>
          <h2 className="mb-2 text-xs font-bold tracking-widest text-muted uppercase">Background recording</h2>
          <Card>
            <Card.Header>
              <Card.Title>Keep recording with the screen off</Card.Title>
              <Card.Description>{battery}</Card.Description>
            </Card.Header>
            <Card.Footer>
              <Button variant="secondary" onPress={() => nativeCall('openBatterySettings').catch(() => {})}>
                Open battery settings
              </Button>
            </Card.Footer>
          </Card>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-xs font-bold tracking-widest text-muted uppercase">About</h2>
        <Card>
          <Card.Content className="flex flex-row items-center gap-4">
            <i className="tiger size-12 shrink-0 text-accent" aria-hidden />
            <div>
              <p className="font-semibold">Tiger Note Taker</p>
              <p className="text-sm text-muted">Record a meeting and get a transcript and notes.</p>
            </div>
          </Card.Content>
        </Card>
      </section>
    </div>
  );
}
