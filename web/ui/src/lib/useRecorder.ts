import { useSyncExternalStore } from 'react';
import { recorder } from './recorder';

export const useRecorder = () => useSyncExternalStore(recorder.subscribe, recorder.getSnapshot);
