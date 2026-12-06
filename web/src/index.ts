export interface Env {
  AI: Ai;
  DB: D1Database;
  ASSETS: Fetcher;
  WHISPER_MODEL: string;
  NOTES_MODEL: string;
}

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const CHUNK_CHARS = 24_000;
const MAX_ADDED_CHARS = 150_000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

const fail = (status: number, message: string) => json({ error: message }, status);

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

// Workers AI chat models return either {response} or an OpenAI-style {choices}.
function chatText(result: unknown): string {
  const r = result as {
    response?: string | null;
    choices?: { message?: { content?: string | null } }[];
  };
  const text = (r.choices?.[0]?.message?.content ?? r.response ?? '').toString();
  // Drop any leaked reasoning block so only the answer is kept.
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

async function chat(env: Env, system: string, user: string, maxTokens = 1500): Promise<string> {
  const result = await env.AI.run(env.NOTES_MODEL as keyof AiModels, {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens,
    // Gemma 4 reasons by default and the reasoning eats the token budget, leaving an empty answer.
    chat_template_kwargs: { enable_thinking: false },
  } as never);
  return chatText(result);
}

const FACTS = ' Only use facts from the transcript. Do not invent names, dates or numbers.';

const STYLES = {
  standard: {
    system:
      'You write concise meeting notes from a transcript. Use Markdown with these sections: ' +
      '"## Summary" (2-4 sentences), "## Key points" (bullets), "## Decisions" (bullets, omit if none), ' +
      '"## Action items" (bullets with owner if stated, omit if none).' + FACTS,
    maxTokens: 1500,
  },
  brief: {
    system:
      'Summarize the meeting in Markdown: a "## Summary" of at most 3 sentences, then "## Key points" with 3 to 5 short bullets.' + FACTS,
    maxTokens: 500,
  },
  detailed: {
    system:
      'You write thorough meeting minutes in Markdown with these sections: "## Summary", "## Topics discussed" ' +
      '(a "###" subheading per topic with bullets), "## Decisions", "## Action items" (owner and deadline if stated), ' +
      '"## Open questions". Omit a section if it has nothing.' + FACTS,
    maxTokens: 2500,
  },
  actions: {
    system:
      'Extract only the follow-ups in Markdown: "## Action items" (bullets, owner and deadline if stated) and ' +
      '"## Decisions" (bullets). Omit a section if empty. If there are none at all, say so in one line.' + FACTS,
    maxTokens: 700,
  },
} as const;

type Style = keyof typeof STYLES;
const asStyle = (v: unknown): Style => (typeof v === 'string' && v in STYLES ? (v as Style) : 'standard');

function splitTranscript(text: string): string[] {
  if (text.length <= CHUNK_CHARS) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > CHUNK_CHARS) {
    let cut = rest.lastIndexOf('. ', CHUNK_CHARS);
    if (cut < CHUNK_CHARS / 2) cut = CHUNK_CHARS;
    parts.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 1);
  }
  if (rest.trim()) parts.push(rest);
  return parts;
}

// Never lose a transcript because the model failed: callers fall back to an empty result.
async function safe<T>(work: Promise<T>, fallback: T): Promise<T> {
  try {
    return await work;
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    return fallback;
  }
}

const FOLLOW_UP =
  ' This transcript is a follow-up session of an earlier meeting. Cover only what is said in it.';

async function makeNotes(
  env: Env,
  transcript: string,
  style: Style = 'standard',
  followUp = false,
): Promise<string> {
  const { maxTokens } = STYLES[style];
  const system = STYLES[style].system + (followUp ? FOLLOW_UP : '');
  const parts = splitTranscript(transcript);
  if (parts.length === 1) {
    return chat(env, system, `Transcript:\n\n${parts[0]}`, maxTokens);
  }
  const partials: string[] = [];
  for (const [i, part] of parts.entries()) {
    partials.push(
      await chat(
        env,
        'Summarize this section of a longer meeting transcript as short bullet points. Only use facts present.',
        `Section ${i + 1} of ${parts.length}:\n\n${part}`,
        800,
      ),
    );
  }
  return chat(env, system, `Section summaries of one meeting:\n\n${partials.join('\n\n')}`, maxTokens);
}

async function makeTitle(env: Env, transcript: string): Promise<string> {
  const title = await chat(
    env,
    'Reply with a meeting title of at most 6 words. No quotes, no punctuation at the end.',
    transcript.slice(0, 6000),
    24,
  );
  return title.replace(/^["'#\s]+|["'\s.]+$/g, '').slice(0, 80) || 'Untitled meeting';
}

async function transcribe(request: Request, env: Env): Promise<Response> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_AUDIO_BYTES) {
    return fail(413, 'Audio is too large. Keep each upload under 20 MB.');
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length === 0) return fail(400, 'No audio received.');
  if (bytes.length > MAX_AUDIO_BYTES) {
    return fail(413, 'Audio is too large. Keep each upload under 20 MB.');
  }
  const result = (await env.AI.run(env.WHISPER_MODEL as keyof AiModels, {
    audio: toBase64(bytes),
  } as never)) as { text?: string };
  return json({ text: (result.text ?? '').trim() });
}

async function createMeeting(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    transcript?: string;
    title?: string;
    style?: string;
  } | null;
  const transcript = body?.transcript?.trim();
  if (!transcript) return fail(400, 'Transcript is required.');

  const fallbackTitle = transcript.split(/\s+/).slice(0, 6).join(' ') || 'Untitled meeting';
  const [notes, aiTitle] = await Promise.all([
    safe(makeNotes(env, transcript, asStyle(body?.style)), ''),
    body?.title?.trim() ? Promise.resolve(body.title.trim()) : safe(makeTitle(env, transcript), ''),
  ]);
  const title = aiTitle && aiTitle !== 'Untitled meeting' ? aiTitle : fallbackTitle;
  const meeting = { id: crypto.randomUUID(), title, transcript, notes, created_at: Date.now() };
  await env.DB.prepare(
    'INSERT INTO meetings (id, title, transcript, notes, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(meeting.id, meeting.title, meeting.transcript, meeting.notes, meeting.created_at)
    .run();
  return json(meeting, 201);
}

// ---------- tags and action items ----------

export function extractTasks(notes: string): string[] {
  const out: string[] = [];
  let inSection = false;
  for (const raw of notes.split('\n')) {
    const line = raw.trim();
    if (/^#{1,6}\s/.test(line)) { inSection = /^#{1,6}\s*action items\b/i.test(line); continue; }
    if (!inSection) continue;
    const bullet = line.match(/^[-*]\s+(.*)/);
    const text = bullet?.[1].replace(/\*\*/g, '').trim();
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

const parseDone = (json: string): string[] => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
};

const tasksFor = (notes: string, doneJson: string) => {
  const done = parseDone(doneJson);
  return extractTasks(notes).map((text) => ({ text, done: done.includes(text) }));
};

export function cleanTags(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const out: string[] = [];
  for (const item of list) {
    const tag = String(item).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length === 8) break;
  }
  return out;
}

const splitTags = (tags: string) => (tags ? tags.split(',') : []);

interface Row {
  id: string; title: string; transcript: string; notes: string;
  created_at: number; updated_at: number | null; pinned: number; tags: string; done: string;
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/transcribe' && method === 'POST') return transcribe(request, env);
  if (path === '/api/meetings' && method === 'POST') return createMeeting(request, env);

  if (path === '/api/meetings' && method === 'GET') {
    const q = url.searchParams.get('q')?.trim();
    const like = `%${q?.replace(/[%_]/g, '') ?? ''}%`;
    const tag = cleanTags(url.searchParams.get('tag') ?? '')[0] ?? '';
    const { results } = await env.DB.prepare(
      'SELECT id, title, created_at, updated_at, pinned, tags, notes, done, substr(notes, 1, 160) AS preview, ' +
        '(LENGTH(TRIM(transcript)) - LENGTH(REPLACE(TRIM(transcript), \' \', \'\')) + 1) AS words FROM meetings ' +
        'WHERE (?1 = \'%%\' OR title LIKE ?1 OR transcript LIKE ?1 OR notes LIKE ?1 OR tags LIKE ?1) ' +
        'AND (?2 = \'\' OR (\',\' || tags || \',\') LIKE \'%,\' || ?2 || \',%\') ' +
        'ORDER BY pinned DESC, COALESCE(updated_at, created_at) DESC LIMIT 200',
    )
      .bind(like, tag)
      .all<Row & { preview: string; words: number }>();
    return json(
      results.map((r) => {
        const tasks = tasksFor(r.notes, r.done);
        return {
          id: r.id, title: r.title, created_at: r.created_at, updated_at: r.updated_at,
          pinned: !!r.pinned, tags: splitTags(r.tags), preview: r.preview, words: r.words,
          tasks_total: tasks.length, tasks_open: tasks.filter((t) => !t.done).length,
        };
      }),
    );
  }

  if (path === '/api/tags' && method === 'GET') {
    const { results } = await env.DB.prepare("SELECT tags FROM meetings WHERE tags != ''").all<{ tags: string }>();
    const counts = new Map<string, number>();
    for (const r of results) for (const t of splitTags(r.tags)) counts.set(t, (counts.get(t) ?? 0) + 1);
    return json([...counts].map(([tag, count]) => ({ tag, count })).sort((x, y) => y.count - x.count || x.tag.localeCompare(y.tag)));
  }

  if (path === '/api/tasks' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT id, title, notes, done, COALESCE(updated_at, created_at) AS at FROM meetings ORDER BY pinned DESC, at DESC LIMIT 200',
    ).all<Row & { at: number }>();
    return json(
      results
        .map((r) => ({ id: r.id, title: r.title, at: r.at, tasks: tasksFor(r.notes, r.done) }))
        .filter((g) => g.tasks.length > 0),
    );
  }

  if (path === '/api/export' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM meetings ORDER BY created_at DESC').all<Row>();
    const body = JSON.stringify(
      {
        app: 'tiger-note-taker',
        exported_at: new Date().toISOString(),
        meetings: results.map((r) => ({
          id: r.id, title: r.title, created_at: r.created_at, updated_at: r.updated_at, pinned: !!r.pinned,
          tags: splitTags(r.tags), notes: r.notes, transcript: r.transcript, tasks: tasksFor(r.notes, r.done),
        })),
      },
      null,
      2,
    );
    return new Response(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="tiger-note-taker-backup.json"',
      },
    });
  }

  const action = path.match(/^\/api\/meetings\/([\w-]+)\/(ask|regenerate|continue|tasks)$/);
  if (action && method === 'POST') {
    const row = await env.DB.prepare('SELECT transcript, notes, done FROM meetings WHERE id = ?')
      .bind(action[1])
      .first<{ transcript: string; notes: string; done: string }>();
    if (!row) return fail(404, 'Meeting not found.');
    const body = (await request.json().catch(() => ({}))) as {
      question?: string;
      text?: string;
      done?: boolean;
      style?: string;
      transcript?: string;
      mode?: string;
      when?: string;
    };

    if (action[2] === 'tasks') {
      const text = body.text?.trim();
      if (!text || typeof body.done !== 'boolean') return fail(400, 'Task text and done are required.');
      if (!extractTasks(row.notes).includes(text)) return fail(404, 'That action item is no longer in the notes.');
      const done = parseDone(row.done).filter((t) => t !== text);
      if (body.done) done.push(text);
      await env.DB.prepare('UPDATE meetings SET done = ? WHERE id = ?').bind(JSON.stringify(done), action[1]).run();
      return json({ tasks: tasksFor(row.notes, JSON.stringify(done)) });
    }

    if (action[2] === 'continue') {
      const added = body.transcript?.trim().slice(0, MAX_ADDED_CHARS);
      if (!added) return fail(400, 'Transcript is required.');
      const when = (body.when ?? '').replace(/[\r\n#*]/g, ' ').trim().slice(0, 60) || 'later';
      const style = asStyle(body.style);
      const transcript = `${row.transcript}\n\n--- Continued ${when} ---\n\n${added}`;

      let notes = row.notes;
      let warning: string | undefined;
      if (body.mode === 'rewrite') {
        // Rewrite everything from the full transcript.
        const fresh = await safe(makeNotes(env, transcript, style), '');
        if (fresh) notes = fresh;
        else warning = 'The new audio was added, but the notes could not be rewritten. Tap Rewrite to try again.';
      } else {
        // Default: keep the earlier notes and add a section for the new session.
        const update = await safe(makeNotes(env, added, style, true), '');
        if (update) {
          const nested = update.replace(/^#{1,2}\s/gm, '### ');
          notes = `${row.notes.trim()}\n\n## Update: ${when}\n\n${nested}`.trim();
        } else {
          warning = 'The new audio was added, but its notes could not be written. Tap Rewrite to try again.';
        }
      }
      await env.DB.prepare('UPDATE meetings SET transcript = ?, notes = ?, updated_at = ? WHERE id = ?')
        .bind(transcript, notes, Date.now(), action[1])
        .run();
      return json({ id: action[1], notes, warning });
    }

    if (action[2] === 'ask') {
      const question = body.question?.trim().slice(0, 500);
      if (!question) return fail(400, 'Question is required.');
      const answer = await chat(
        env,
        'Answer the question using only the meeting transcript below. Be brief and direct. ' +
          'If the transcript does not contain the answer, say you cannot find it in this meeting.',
        `Transcript:\n\n${row.transcript.slice(0, 120_000)}\n\nQuestion: ${question}`,
        600,
      );
      return json({ answer: answer || 'No answer was produced.' });
    }

    const notes = await makeNotes(env, row.transcript, asStyle(body.style));
    if (!notes) return fail(502, 'The AI returned no notes. Please try again.');
    await env.DB.prepare('UPDATE meetings SET notes = ? WHERE id = ?').bind(notes, action[1]).run();
    return json({ notes });
  }

  const match = path.match(/^\/api\/meetings\/([\w-]+)$/);
  if (match) {
    const id = match[1];
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM meetings WHERE id = ?').bind(id).first<Row>();
      if (!row) return fail(404, 'Meeting not found.');
      const { done, ...rest } = row;
      return json({ ...rest, pinned: !!row.pinned, tags: splitTags(row.tags), tasks: tasksFor(row.notes, done) });
    }
    if (method === 'PATCH') {
      const body = (await request.json().catch(() => null)) as { title?: string; pinned?: boolean; tags?: unknown } | null;
      const sets: string[] = [];
      const values: (string | number)[] = [];
      if (body?.title !== undefined) {
        const title = body.title.trim().slice(0, 80);
        if (!title) return fail(400, 'Title cannot be empty.');
        sets.push('title = ?'); values.push(title);
      }
      if (typeof body?.pinned === 'boolean') { sets.push('pinned = ?'); values.push(body.pinned ? 1 : 0); }
      if (body?.tags !== undefined) { sets.push('tags = ?'); values.push(cleanTags(body.tags).join(',')); }
      if (!sets.length) return fail(400, 'Nothing to update.');
      await env.DB.prepare(`UPDATE meetings SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id).run();
      const saved = await env.DB.prepare('SELECT title, pinned, tags FROM meetings WHERE id = ?').bind(id).first<Row>();
      if (!saved) return fail(404, 'Meeting not found.');
      return json({ title: saved.title, pinned: !!saved.pinned, tags: splitTags(saved.tags) });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM meetings WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
  }

  return fail(404, 'Not found.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error.';
      // Workers AI returns 3036 once the free daily Neuron allowance is used up.
      if (/3036|daily free allocation/i.test(message)) {
        return fail(429, 'Daily free AI allowance used up. Try again after 00:00 UTC.');
      }
      console.error(message);
      return fail(500, 'Something went wrong. Please try again.');
    }
  },
} satisfies ExportedHandler<Env>;
