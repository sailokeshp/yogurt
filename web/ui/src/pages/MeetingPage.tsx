import { useEffect, useState } from 'react';
import {
  AlertDialog, Button, Card, Chip, Dropdown, Input, Label, Modal, ProgressBar, Skeleton, Spinner, Tabs, TextField, toast,
} from '@heroui/react';
import { api, type Meeting, type Style, type TagCount } from '../lib/api';
import { fmtStamp, fmtTime, minutesFor, whatsappText, wordCount } from '../lib/format';
import { PaperPlane, ArrowRotateLeft, ArrowUpFromSquare, Comment, Ellipsis, Pencil, Plus, Pin, TrashBin } from '@gravity-ui/icons';
import { go } from '../lib/route';
import { Notes } from '../components/Notes';
import { StylePicker } from '../components/StylePicker';
import { TaskRow } from '../components/TaskRow';
import { SectionHead, Spec } from '../components/ui';

interface QA { q: string; a: string | null; failed?: boolean }
type Tab = 'notes' | 'transcript' | 'tasks';

// Continued sessions are joined by "--- Continued <when> ---" lines; show them as dividers.
function Transcript({ text }: { text: string }) {
  const parts = text.split(/\n*--- Continued (.*?) ---\n*/g);
  return (
    <div className="leading-relaxed">
      {parts.map((p, i) =>
        i % 2
          ? <p key={i} className="my-4 inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent">Continued {p}</p>
          : <p key={i} className="whitespace-pre-wrap">{p}</p>,
      )}
    </div>
  );
}

export function MeetingPage({ id }: { id: string }) {
  const [m, setM] = useState<Meeting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('notes');
  const [style, setStyle] = useState<Style>('standard');
  const [rewriting, setRewriting] = useState(false);
  const [question, setQuestion] = useState('');
  const [qa, setQa] = useState<QA[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [draftTags, setDraftTags] = useState('');
  const [known, setKnown] = useState<TagCount[]>([]);

  useEffect(() => {
    let live = true;
    setM(null); setError(null); setQa([]); setTab('notes');
    api.get(id).then((r) => live && setM(r)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [id]);

  if (error) return <p className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-danger">{error}</p>;
  if (!m) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-4 w-1/3 rounded-full" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  }

  const words = wordCount(m.transcript);
  const done = m.tasks.filter((t) => t.done).length;
  const when = `${fmtStamp(m.created_at)} ${fmtTime(m.created_at)}`;
  const current = () => (tab === 'transcript' ? m.transcript : m.notes);
  const asMarkdown = () => `# ${m.title}\n${when}\n\n${m.notes}\n\n## Transcript\n\n${m.transcript}\n`;

  const rewrite = async () => {
    setRewriting(true);
    try { setM({ ...m, notes: (await api.regenerate(m.id, style)).notes }); toast.success('Notes rewritten'); }
    catch (e) { toast.danger((e as Error).message); }
    setRewriting(false);
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setQuestion('');
    setQa((prev) => [{ q, a: null }, ...prev]);
    try {
      const { answer } = await api.ask(m.id, q);
      setQa((prev) => prev.map((x) => (x.q === q && x.a === null ? { ...x, a: answer } : x)));
    } catch (err) {
      setQa((prev) => prev.map((x) => (x.q === q && x.a === null ? { ...x, a: (err as Error).message, failed: true } : x)));
    }
  };

  const toggleTask = async (text: string, value: boolean) => {
    const before = m.tasks;
    setM({ ...m, tasks: m.tasks.map((t) => (t.text === text ? { ...t, done: value } : t)) });
    try { await api.toggleTask(m.id, text, value); }
    catch (e) { setM((cur) => (cur ? { ...cur, tasks: before } : cur)); toast.danger((e as Error).message); }
  };

  const share = async () => {
    const name = `${m.title.replace(/[^\w\- ]+/g, '').trim() || 'meeting'}.md`;
    const file = new File([asMarkdown()], name, { type: 'text/markdown' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: m.title });
      else if (navigator.share) await navigator.share({ title: m.title, text: asMarkdown() });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
    } catch { /* the user closed the share sheet */ }
  };

  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${label} copied`); }
    catch { toast.danger('Copy failed'); }
  };

  const whatsapp = () => {
    const text = whatsappText(m.title, when, current(), `${location.origin}/#/m/${m.id}`);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  const togglePin = async () => {
    try { const r = await api.update(m.id, { pinned: !m.pinned }); setM({ ...m, pinned: r.pinned }); toast.success(r.pinned ? 'Pinned to top' : 'Unpinned'); }
    catch (e) { toast.danger((e as Error).message); }
  };

  const saveTitle = async () => {
    const title = draftTitle.trim();
    if (!title || title === m.title) { setRenameOpen(false); return; }
    try { const r = await api.update(m.id, { title }); setM({ ...m, title: r.title }); setRenameOpen(false); toast.success('Renamed'); }
    catch (e) { toast.danger((e as Error).message); }
  };

  const saveTags = async () => {
    try {
      const r = await api.update(m.id, { tags: draftTags.split(',') });
      setM({ ...m, tags: r.tags }); setTagsOpen(false); toast.success('Tags saved');
    } catch (e) { toast.danger((e as Error).message); }
  };

  const openTags = () => {
    setDraftTags(m.tags.join(', ')); setTagsOpen(true);
    api.tags().then(setKnown).catch(() => {});
  };

  const remove = async () => {
    try { await api.remove(m.id); go('#/'); toast.success('Meeting deleted'); }
    catch (e) { toast.danger((e as Error).message); }
  };

  return (
    <div>
      <div className="print:hidden">
        <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-muted">
          {m.pinned && <span className="inline-flex items-center gap-1 text-accent"><Pin className="size-4" /> Pinned</span>}
          {m.pinned && <span aria-hidden>·</span>}
          <span>{fmtStamp(m.created_at)}</span>
        </p>
        <h1 className="display display-lg break-words">{m.title}</h1>

        <dl className="mt-5 grid grid-cols-2 gap-3">
          <Spec k="Recorded" v={<>{fmtStamp(m.created_at)} <span className="font-medium text-muted">{fmtTime(m.created_at)}</span></>} />
          <Spec k="Words" v={words.toLocaleString()} />
          <Spec k="Length" v={`~${minutesFor(words)} min`} />
          <Spec k="Tasks" v={m.tasks.length ? `${done} of ${m.tasks.length} done` : 'None'} accent={m.tasks.length > done} />
        </dl>
        {m.updated_at && <p className="mt-2 text-sm text-muted">Continued {fmtStamp(m.updated_at)}, {fmtTime(m.updated_at)}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {m.tags.map((t) => <Chip key={t} size="sm">#{t}</Chip>)}
          <Button size="sm" variant="secondary" className="rounded-full" onPress={openTags}>{m.tags.length ? 'Edit tags' : '+ Add tags'}</Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button size="lg" fullWidth className="col-span-2 rounded-full" onPress={() => go(`#/m/${m.id}/add`)}>
            <Plus /> Continue this meeting
          </Button>
          <Button variant="secondary" fullWidth className="rounded-full" onPress={whatsapp}>
            <Comment className="text-[#25d366]" /> WhatsApp
          </Button>
          <Dropdown>
            <Button variant="secondary" fullWidth className="rounded-full"><ArrowUpFromSquare /> Export</Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(k) => {
                  if (k === 'md') share();
                  else if (k === 'print') window.print();
                  else if (k === 'copy-notes') copy(m.notes, 'Notes');
                  else if (k === 'copy-transcript') copy(m.transcript, 'Transcript');
                }}
              >
                <Dropdown.Item id="md" textValue="Markdown file"><Label>Markdown file or share</Label></Dropdown.Item>
                <Dropdown.Item id="print" textValue="Print or PDF"><Label>Print or save as PDF</Label></Dropdown.Item>
                <Dropdown.Item id="copy-notes" textValue="Copy notes"><Label>Copy notes</Label></Dropdown.Item>
                <Dropdown.Item id="copy-transcript" textValue="Copy transcript"><Label>Copy transcript</Label></Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
          <Button variant="secondary" fullWidth className="rounded-full" onPress={togglePin}><Pin /> {m.pinned ? 'Unpin' : 'Pin to top'}</Button>
          <Dropdown>
            <Button variant="secondary" fullWidth className="rounded-full"><Ellipsis /> More</Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(k) => {
                  if (k === 'rename') { setDraftTitle(m.title); setRenameOpen(true); }
                  else if (k === 'delete') setDeleteOpen(true);
                }}
              >
                <Dropdown.Item id="rename" textValue="Rename"><Pencil className="size-4" /><Label>Rename</Label></Dropdown.Item>
                <Dropdown.Item id="delete" textValue="Delete" variant="danger"><TrashBin className="size-4" /><Label>Delete</Label></Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>

        <Tabs className="mt-7" selectedKey={tab} onSelectionChange={(k) => setTab(k as Tab)}>
          <Tabs.ListContainer>
            <Tabs.List aria-label="View">
              <Tabs.Tab id="notes" className="flex-1">Notes<Tabs.Indicator /></Tabs.Tab>
              <Tabs.Tab id="transcript" className="flex-1">Transcript<Tabs.Indicator /></Tabs.Tab>
              <Tabs.Tab id="tasks" className="flex-1">Tasks{m.tasks.length > 0 && <span className="num ml-1">{done}/{m.tasks.length}</span>}<Tabs.Indicator /></Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>

          <Tabs.Panel id="notes" className="pt-4">
            <Card variant="secondary" className="mb-3">
              <div className="flex items-end gap-3">
                <StylePicker label="Rewrite notes as" value={style} onChange={setStyle} className="flex-1" />
                <Button variant="secondary" className="rounded-full" isDisabled={rewriting} onPress={rewrite}>
                  {rewriting ? <Spinner size="sm" color="current" /> : <ArrowRotateLeft />} Rewrite
                </Button>
              </div>
            </Card>
            <Card><Notes text={m.notes} /></Card>
          </Tabs.Panel>

          <Tabs.Panel id="transcript" className="pt-4">
            <Card><Transcript text={m.transcript} /></Card>
          </Tabs.Panel>

          <Tabs.Panel id="tasks" className="pt-4">
            <Card>
              {m.tasks.length === 0 ? (
                <p className="py-4 text-center text-muted">No action items in these notes.</p>
              ) : (
                <>
                  <ProgressBar value={Math.round((done / m.tasks.length) * 100)} aria-label="Tasks complete" className="mb-2">
                    <div className="mb-1.5 flex justify-between text-sm font-semibold"><Label>Progress</Label><ProgressBar.Output /></div>
                    <ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track>
                  </ProgressBar>
                  <ul className="divide-y divide-[var(--line)]">
                    {m.tasks.map((t) => <li key={t.text}><TaskRow task={t} onToggle={(v) => toggleTask(t.text, v)} /></li>)}
                  </ul>
                </>
              )}
            </Card>
          </Tabs.Panel>
        </Tabs>

        <section className="mt-9">
          <SectionHead title="Ask about this meeting" />
          <form onSubmit={ask} className="mt-3 flex items-stretch gap-2">
            <TextField className="flex-1" value={question} onChange={setQuestion} aria-label="Question" fullWidth>
              <Input placeholder="What did we decide?" maxLength={500} />
            </TextField>
            <Button type="submit" className="rounded-full" isDisabled={!question.trim()}><PaperPlane /> Ask</Button>
          </form>
          <div className="mt-3 grid gap-3">
            {qa.map((x, i) => (
              <Card key={`${x.q}-${i}`} variant="secondary">
                <p className="font-bold">{x.q}</p>
                {x.a === null
                  ? <p className="flex items-center gap-2 text-muted"><Spinner size="sm" /> Thinking…</p>
                  : <p className={`whitespace-pre-wrap ${x.failed ? 'text-danger' : ''}`}>{x.a}</p>}
              </Card>
            ))}
          </div>
        </section>
      </div>

      {/* What gets printed or saved as PDF: the whole meeting, no controls. */}
      <article className="hidden print:block">
        <h1 className="display text-4xl">{m.title}</h1>
        <p className="mt-1 text-sm">{when} · {words.toLocaleString()} words</p>
        <hr className="my-4 border-black" />
        <Notes text={m.notes} />
        {m.tasks.length > 0 && (
          <>
            <h2 className="mt-6 border-t border-black pt-2 font-bold">Action items</h2>
            <ul className="mt-2">{m.tasks.map((t) => <li key={t.text}>[{t.done ? 'x' : ' '}] {t.text}</li>)}</ul>
          </>
        )}
        <h2 className="mt-6 border-t border-black pt-2 font-bold">Transcript</h2>
        <Transcript text={m.transcript} />
      </article>

      <Modal.Backdrop isOpen={renameOpen} onOpenChange={setRenameOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.CloseTrigger />
            <Modal.Header><Modal.Heading>Rename meeting</Modal.Heading></Modal.Header>
            <Modal.Body>
              <TextField value={draftTitle} onChange={setDraftTitle} aria-label="Meeting title" fullWidth autoFocus><Input maxLength={80} /></TextField>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="tertiary">Cancel</Button>
              <Button onPress={saveTitle}>Save</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={tagsOpen} onOpenChange={setTagsOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[460px]">
            <Modal.CloseTrigger />
            <Modal.Header><Modal.Heading>Tags</Modal.Heading></Modal.Header>
            <Modal.Body className="grid gap-3">
              <p className="text-sm text-muted">Separate with commas. Up to 8 tags, using letters, numbers and dashes.</p>
              <TextField value={draftTags} onChange={setDraftTags} aria-label="Tags" fullWidth autoFocus><Input placeholder="work, launch, finance" /></TextField>
              {known.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="Existing tags">
                  {known.map((t) => (
                    <Button key={t.tag} size="sm" variant="secondary" className="rounded-full" onPress={() => setDraftTags((d) => (d.split(',').map((x) => x.trim()).includes(t.tag) ? d : d.trim() ? `${d.trim().replace(/,$/, '')}, ${t.tag}` : t.tag))}>
                      +#{t.tag}
                    </Button>
                  ))}
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="tertiary">Cancel</Button>
              <Button onPress={saveTags}>Save</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <AlertDialog.Backdrop isOpen={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Delete this meeting?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body><p>“{m.title}” and its transcript, notes and tasks are removed permanently.</p></AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary">Cancel</Button>
              <Button slot="close" variant="danger" onPress={remove}>Delete</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}
