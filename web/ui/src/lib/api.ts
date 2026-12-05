export type Style = 'standard' | 'brief' | 'detailed' | 'actions';
export type ContinueMode = 'append' | 'rewrite';

export const STYLE_OPTIONS: { id: Style; label: string; hint: string }[] = [
  { id: 'standard', label: 'Standard', hint: 'Summary, points, actions' },
  { id: 'brief', label: 'Brief', hint: 'Quick summary' },
  { id: 'detailed', label: 'Detailed', hint: 'Full minutes' },
  { id: 'actions', label: 'Action items', hint: 'Follow-ups only' },
];

export interface MeetingSummary {
  id: string;
  title: string;
  created_at: number;
  updated_at: number | null;
  preview: string;
}

export interface Meeting {
  id: string;
  title: string;
  transcript: string;
  notes: string;
  created_at: number;
  updated_at: number | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const enc = encodeURIComponent;

export const api = {
  list: (q: string) => request<MeetingSummary[]>(`/api/meetings?q=${enc(q)}`),
  get: (id: string) => request<Meeting>(`/api/meetings/${enc(id)}`),
  remove: (id: string) => request<{ ok: true }>(`/api/meetings/${enc(id)}`, { method: 'DELETE' }),
  rename: (id: string, title: string) => request<{ title: string }>(`/api/meetings/${enc(id)}`, json('PATCH', { title })),
  ask: (id: string, question: string) => request<{ answer: string }>(`/api/meetings/${enc(id)}/ask`, json('POST', { question })),
  regenerate: (id: string, style: Style) => request<{ notes: string }>(`/api/meetings/${enc(id)}/regenerate`, json('POST', { style })),
  create: (body: { transcript: string; style: Style }) => request<{ id: string }>('/api/meetings', json('POST', body)),
  continue: (id: string, body: { transcript: string; style: Style; mode: ContinueMode; when: string }) =>
    request<{ id: string; notes: string; warning?: string }>(`/api/meetings/${enc(id)}/continue`, json('POST', body)),
  async transcribe(blob: Blob): Promise<string> {
    const { text } = await request<{ text: string }>('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': blob.type || 'application/octet-stream' },
      body: blob,
    });
    return text;
  },
};
