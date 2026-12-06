import { useEffect } from 'react';
import { Toast, toast } from '@heroui/react';
import { go, useRoute } from './lib/route';
import { useTheme } from './lib/theme';
import { recorder } from './lib/recorder';
import { useRecorder } from './lib/useRecorder';
import { Shell } from './components/Shell';
import { HomePage } from './pages/HomePage';
import { RecordPage } from './pages/RecordPage';
import { MeetingPage } from './pages/MeetingPage';
import { SettingsPage } from './pages/SettingsPage';
import { TasksPage } from './pages/TasksPage';

export default function App() {
  const route = useRoute();
  const [theme, setTheme] = useTheme();
  const rec = useRecorder();

  useEffect(() => { void recorder.init(); }, []);

  // When a recording has been saved (here or by the Android service), open it.
  useEffect(() => {
    if (!rec.meetingId) return;
    go(`#/m/${rec.meetingId}`);
    if (rec.warning) toast.warning(rec.warning);
    recorder.acknowledge();
  }, [rec.meetingId, rec.warning]);

  useEffect(() => { window.scrollTo(0, 0); }, [route.name, 'id' in route ? route.id : '']);

  return (
    <>
      <Toast.Provider placement="top" />
      <Shell route={route}>
        {route.name === 'home' && <HomePage />}
        {route.name === 'new' && <RecordPage />}
        {route.name === 'add' && <RecordPage key={route.id} continueId={route.id} />}
        {route.name === 'meeting' && <MeetingPage id={route.id} />}
        {route.name === 'tasks' && <TasksPage />}
        {route.name === 'settings' && <SettingsPage theme={theme} setTheme={setTheme} />}
      </Shell>
    </>
  );
}
