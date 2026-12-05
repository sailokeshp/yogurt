// Bridge to the Android app (Capacitor). In a normal browser none of this is used.
export interface NativeState {
  api?: number; // 2 = can continue an existing meeting
  status: 'idle' | 'recording' | 'paused' | 'processing' | 'done' | 'error';
  elapsedMs: number;
  level: number;
  text: string;
  meetingId: string | null;
  error: string | null;
}

interface CapacitorGlobal {
  getPlatform?: () => string;
  Plugins?: Record<string, Record<string, (opts?: unknown) => Promise<unknown>> | undefined>;
  nativePromise?: (plugin: string, method: string, opts: unknown) => Promise<unknown>;
}

const cap = (): CapacitorGlobal | undefined => (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;

export const inAndroidApp = () => cap()?.getPlatform?.() === 'android';

export function nativeCall<T = unknown>(method: string, opts: Record<string, unknown> = {}): Promise<T> {
  const c = cap();
  const plugin = c?.Plugins?.NoteRecorder;
  if (plugin?.[method]) return plugin[method](opts) as Promise<T>;
  if (c?.nativePromise) return c.nativePromise('NoteRecorder', method, opts) as Promise<T>;
  return Promise.reject(new Error('Recorder not available'));
}
