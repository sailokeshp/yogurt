export type Style = 'standard' | 'brief' | 'detailed' | 'actions';
export type ContinueMode = 'append' | 'rewrite';

export const STYLE_OPTIONS: { id: Style; label: string; hint: string }[] = [
  { id: 'standard', label: 'Standard', hint: 'Summary, points, actions' },
  { id: 'brief', label: 'Brief', hint: 'Quick summary' },
  { id: 'detailed', label: 'Detailed', hint: 'Full minutes' },
  { id: 'actions', label: 'Action items', hint: 'Follow-ups only' },
];

export interface Task { text: string; done: boolean }

export interface MeetingSummary {
  id: string;
  title: string;
  created_at: number;
  updated_at: number | null;
  pinned: boolean;
  tags: string[];
  preview: string;
  words: number;
  tasks_total: number;
  tasks_open: number;
}

export interface Meeting {
  id: string;
  title: string;
  transcript: string;
  notes: string;
  created_at: number;
  updated_at: number | null;
  pinned: boolean;
  tags: string[];
  tasks: Task[];
}

export interface TaskGroup { id: string; title: string; at: number; tasks: Task[] }
export interface TagCount { tag: string; count: number }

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
  list: (q: string, tag = '') => request<MeetingSummary[]>(`/api/meetings?q=${enc(q)}&tag=${enc(tag)}`),
  tags: () => request<TagCount[]>('/api/tags'),
  tasks: () => request<TaskGroup[]>('/api/tasks'),
  toggleTask: (id: string, text: string, done: boolean) =>
    request<{ tasks: Task[] }>(`/api/meetings/${enc(id)}/tasks`, json('POST', { text, done })),
  update: (id: string, patch: { title?: string; pinned?: boolean; tags?: string[] }) =>
    request<{ title: string; pinned: boolean; tags: string[] }>(`/api/meetings/${enc(id)}`, json('PATCH', patch)),
  async exportAll(): Promise<{ blob: Blob; count: number }> {
    const res = await fetch('/api/export');
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    const text = await res.text();
    return { blob: new Blob([text], { type: 'application/json' }), count: (JSON.parse(text).meetings as unknown[]).length };
  },
  get: (id: string) => request<Meeting>(`/api/meetings/${enc(id)}`),
  remove: (id: string) => request<{ ok: true }>(`/api/meetings/${enc(id)}`, { method: 'DELETE' }),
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
