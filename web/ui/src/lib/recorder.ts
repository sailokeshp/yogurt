import { api, type ContinueMode, type Style } from './api';
import { inAndroidApp, nativeCall, type NativeState } from './native';

export type RecStatus = 'idle' | 'recording' | 'paused' | 'processing' | 'error';

export interface RecSnapshot {
  status: RecStatus;
  engine: 'web' | 'android' | null;
  elapsedMs: number;
  level: number; // 0..1 microphone level
  text: string; // live transcript so far
  error: string | null;
  note: string | null; // non-fatal hint shown on the record screen
  meetingId: string | null; // set when a meeting was saved; the UI navigates and resets
  warning: string | null;
}

export interface StartOptions {
  style: Style;
  continueId?: string;
  mode?: ContinueMode;
}

const SEGMENT_MS = 90_000; // restart the recorder so each piece is a standalone audio file
const MAX_UPLOAD = 20 * 1024 * 1024;

const EMPTY: RecSnapshot = {
  status: 'idle', engine: null, elapsedMs: 0, level: 0, text: '', error: null, note: null, meetingId: null, warning: null,
};

const when = () => new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  return options.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';
}

class Recorder {
  private snap: RecSnapshot = EMPTY;
  private listeners = new Set<() => void>();

  // Android app
  private nativeApi: number | null = null;
  private poll: number | undefined;

  // Browser recorder
  private stream?: MediaStream;
  private rec?: MediaRecorder;
  private segTimer?: number;
  private tick?: number;
  private wakeLock?: WakeLockSentinel | null;
  private audioCtx?: AudioContext;
  private meterRaf?: number;
  private runStart = 0;
  private elapsedBefore = 0;
  private parts: string[] = [];
  private queue: Promise<void> = Promise.resolve();
  private queueError: Error | null = null;
  private opts: StartOptions = { style: 'standard' };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.snap;

  private set(patch: Partial<RecSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }

  get canRecordInBrowser() {
    return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
  }

  /** Call once at startup: re-attaches to a recording the Android service is already running. */
  async init() {
    if (!inAndroidApp()) return;
    try {
      const s = await nativeCall<NativeState>('getState');
      this.nativeApi = s.api ?? 1;
      if (s.status !== 'idle') { this.apply(s); this.startPolling(); }
    } catch { this.nativeApi = null; }
  }

  private useAndroid(opts: StartOptions) {
    if (this.nativeApi === null) return false;
    return !opts.continueId || this.nativeApi >= 2; // an older app build would save a separate meeting
  }

  async start(opts: StartOptions) {
    if (this.snap.status !== 'idle' && this.snap.status !== 'error') return;
    this.opts = opts;
    this.set({ ...EMPTY });
    if (this.useAndroid(opts)) return this.startAndroid(opts);
    if (inAndroidApp() && opts.continueId && this.nativeApi !== null) {
      this.set({ note: 'Update the Android app to continue meetings with the screen off. Keep this screen on while recording.' });
    }
    return this.startWeb(opts);
  }

  async pause() {
    if (this.snap.engine === 'android') await nativeCall('pause').catch((e: Error) => this.fail(e.message));
    else this.pauseWeb();
  }

  async resume() {
    if (this.snap.engine === 'android') await nativeCall('resume').catch((e: Error) => this.fail(e.message));
    else this.resumeWeb();
  }

  async stop() {
    if (this.snap.engine === 'android') await nativeCall('stop').catch((e: Error) => this.fail(e.message));
    else await this.stopWeb();
  }

  /** Transcribes an audio file instead of recording one. */
  async uploadFile(file: File, opts: StartOptions) {
    if (this.snap.status !== 'idle' && this.snap.status !== 'error') return;
    this.opts = opts;
    this.parts = [];
    this.set({ ...EMPTY, status: 'processing', engine: 'web' });
    try {
      if (file.size > MAX_UPLOAD) throw new Error('That file is over 20 MB. Try a shorter clip.');
      await this.transcribeBlob(file);
      await this.finish();
    } catch (e) {
      this.fail((e as Error).message);
    }
  }

  /** Clears a finished or failed session so the screen is ready for the next one. */
  reset() {
    if (this.snap.status === 'idle' || this.snap.status === 'error') this.set({ ...EMPTY });
  }

  private fail(message: string) {
    this.set({ status: 'error', error: message, level: 0 });
  }

  // ---------- Android service ----------

  private async startAndroid(opts: StartOptions) {
    this.set({ engine: 'android', status: 'recording' });
    try {
      await nativeCall('start', {
        apiBase: location.origin,
        style: opts.style,
        continueId: opts.continueId ?? '',
        mode: opts.mode ?? '',
        when: when(),
      });
      this.startPolling();
    } catch (e) {
      this.set({ engine: null });
      this.fail((e as Error).message || 'Could not start recording.');
    }
  }

  private apply(s: NativeState) {
    const status: RecStatus = s.status === 'done' || s.status === 'idle' ? 'idle' : s.status;
    this.set({ engine: 'android', status, elapsedMs: s.elapsedMs, level: s.level || 0, text: s.text || '' });
  }

  private startPolling() {
    window.clearInterval(this.poll);
    this.poll = window.setInterval(async () => {
      try {
        const s = await nativeCall<NativeState>('getState');
        if (s.status === 'done' && s.meetingId) {
          window.clearInterval(this.poll);
          await nativeCall('reset').catch(() => {});
          this.set({ ...EMPTY, meetingId: s.meetingId });
        } else if (s.status === 'error') {
          window.clearInterval(this.poll);
          await nativeCall('reset').catch(() => {});
          this.set({ ...EMPTY, status: 'error', error: s.error || 'Something went wrong.', text: s.text || '' });
        } else if (s.status === 'idle') {
          window.clearInterval(this.poll);
          this.set({ ...EMPTY });
        } else {
          this.apply(s);
        }
      } catch { /* keep polling */ }
    }, 300);
  }

  // ---------- Browser recorder ----------

  private async startWeb(opts: StartOptions) {
    if (!this.canRecordInBrowser) return this.fail('Recording is not supported in this browser. Upload a file instead.');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return this.fail('Microphone access was blocked. Allow it in your browser settings.');
    }
    this.opts = opts;
    this.parts = [];
    this.queue = Promise.resolve();
    this.queueError = null;
    this.elapsedBefore = 0;
    this.runStart = Date.now();
    try { this.wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
    this.set({ engine: 'web', status: 'recording' });
    this.startMeter();
    this.tick = window.setInterval(() => {
      if (this.snap.status === 'recording') {
        this.set({ elapsedMs: this.elapsedBefore + (Date.now() - this.runStart) });
      }
    }, 250);
    this.startSegment();
  }

  private startSegment() {
    if (!this.stream) return;
    const chunks: BlobPart[] = [];
    const mime = pickMime();
    const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.rec = rec;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || mime });
      if (blob.size > 0) {
        this.queue = this.queue
          .then(() => this.transcribeBlob(blob))
          .catch((e: Error) => { this.queueError = e; });
      }
      if (this.snap.status === 'recording') this.startSegment();
    };
    rec.start();
    this.segTimer = window.setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, SEGMENT_MS);
  }

  private async transcribeBlob(blob: Blob) {
    if (blob.size > MAX_UPLOAD) throw new Error('That file is over 20 MB. Try a shorter clip.');
    const text = await api.transcribe(blob);
    if (text) {
      this.parts.push(text);
      this.set({ text: this.parts.join(' ') });
    }
  }

  // Pausing closes the current segment so its audio is transcribed right away.
  private pauseWeb() {
    if (this.snap.status !== 'recording') return;
    this.elapsedBefore += Date.now() - this.runStart;
    this.set({ status: 'paused', elapsedMs: this.elapsedBefore, level: 0 });
    window.clearTimeout(this.segTimer);
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = false; });
  }

  private resumeWeb() {
    if (this.snap.status !== 'paused') return;
    this.runStart = Date.now();
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = true; });
    this.set({ status: 'recording' });
    this.startSegment();
  }

  private async stopWeb() {
    if (this.snap.status !== 'recording' && this.snap.status !== 'paused') return;
    if (this.snap.status === 'recording') this.elapsedBefore += Date.now() - this.runStart;
    this.set({ status: 'processing', elapsedMs: this.elapsedBefore, level: 0 });
    window.clearTimeout(this.segTimer);
    window.clearInterval(this.tick);
    this.stopMeter();
    const rec = this.rec;
    if (rec && rec.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const prev = rec.onstop;
        rec.onstop = (e) => { prev?.call(rec, e); resolve(); };
        rec.stop();
      });
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    try { await this.wakeLock?.release(); } catch { /* ignore */ }
    try {
      await this.queue;
      if (this.queueError && this.parts.length === 0) throw this.queueError;
      await this.finish();
    } catch (e) {
      this.fail((e as Error).message);
    }
  }

  private async finish() {
    const transcript = this.parts.join(' ').trim();
    if (!transcript) return this.fail('No speech was detected.');
    const { style, continueId, mode } = this.opts;
    if (continueId) {
      const r = await api.continue(continueId, { transcript, style, mode: mode ?? 'append', when: when() });
      this.set({ ...EMPTY, meetingId: continueId, warning: r.warning ?? null });
    } else {
      const m = await api.create({ transcript, style });
      this.set({ ...EMPTY, meetingId: m.id });
    }
  }

  // Live microphone level drives the pulsing ring behind the record button.
  private startMeter() {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      this.audioCtx.createMediaStreamSource(this.stream!).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let level = 0;
      const frame = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        level += (Math.min(peak / 64, 1) - level) * 0.25;
        if (this.snap.status === 'recording') this.set({ level });
        this.meterRaf = requestAnimationFrame(frame);
      };
      frame();
    } catch { /* the ring is decorative */ }
  }

  private stopMeter() {
    if (this.meterRaf) cancelAnimationFrame(this.meterRaf);
    this.audioCtx?.close().catch(() => {});
    this.audioCtx = undefined;
  }

  /** Consumed by the UI after it has navigated to the saved meeting. */
  acknowledge() {
    this.set({ meetingId: null, warning: null });
  }
}

export const recorder = new Recorder();
