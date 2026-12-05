import { useEffect, useState } from 'react';
import {
  AlertDialog, Button, Card, Chip, Dropdown, Label, Modal, Skeleton, Spinner, Tabs, TextField, Input, toast,
} from '@heroui/react';
import {
  ArrowRotateLeft, Comment, Copy, Ellipsis, PaperPlane, Pencil, Plus, ArrowUpFromSquare, TrashBin,
} from '@gravity-ui/icons';
import { api, type Meeting, type Style } from '../lib/api';
import { fmtDate, whatsappText, wordCount } from '../lib/format';
import { go } from '../lib/route';
import { Notes } from '../components/Notes';
import { StylePicker } from '../components/StylePicker';

interface QA { q: string; a: string | null; failed?: boolean }

export function MeetingPage({ id }: { id: string }) {
  const [m, setM] = useState<Meeting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'notes' | 'transcript'>('notes');
  const [style, setStyle] = useState<Style>('standard');
  const [rewriting, setRewriting] = useState(false);
  const [question, setQuestion] = useState('');
  const [qa, setQa] = useState<QA[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setM(null); setError(null); setQa([]);
    api.get(id).then((r) => live && setM(r)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [id]);

  if (error) return <p className="py-16 text-center text-danger">{error}</p>;
  if (!m) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-9 w-2/3 rounded-lg" />
        <Skeleton className="h-5 w-1/2 rounded-lg" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const words = wordCount(m.transcript);
  const current = () => (tab === 'notes' ? m.notes : m.transcript);
  const asMarkdown = () => `# ${m.title}\n${fmtDate(m.created_at)}\n\n${m.notes}\n\n## Transcript\n\n${m.transcript}\n`;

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

  const copy = async () => {
    try { await navigator.clipboard.writeText(current()); toast.success('Copied'); }
    catch { toast.danger('Copy failed'); }
  };

  const whatsapp = () => {
    const text = whatsappText(m.title, fmtDate(m.created_at), current(), `${location.origin}/#/m/${m.id}`);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  const saveTitle = async () => {
    const title = draftTitle.trim();
    if (!title || title === m.title) { setRenameOpen(false); return; }
    try { await api.rename(m.id, title); setM({ ...m, title }); setRenameOpen(false); toast.success('Renamed'); }
    catch (e) { toast.danger((e as Error).message); }
  };

  const remove = async () => {
    try { await api.remove(m.id); go('#/'); toast.success('Meeting deleted'); }
    catch (e) { toast.danger((e as Error).message); }
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <h1 className="text-3xl leading-tight font-bold tracking-tight">{m.title}</h1>
        <Dropdown>
          <Button isIconOnly variant="secondary" aria-label="More actions" className="mt-0.5 shrink-0">
            <Ellipsis />
          </Button>
          <Dropdown.Popover>
            <Dropdown.Menu
              onAction={(key) => {
                if (key === 'copy') copy();
                else if (key === 'share') share();
                else if (key === 'rename') { setDraftTitle(m.title); setRenameOpen(true); }
                else if (key === 'delete') setDeleteOpen(true);
              }}
            >
              <Dropdown.Item id="copy" textValue="Copy"><Copy className="size-4" /><Label>Copy {tab}</Label></Dropdown.Item>
              <Dropdown.Item id="share" textValue="Share or save"><ArrowUpFromSquare className="size-4" /><Label>Share / save as file</Label></Dropdown.Item>
              <Dropdown.Item id="rename" textValue="Rename"><Pencil className="size-4" /><Label>Rename</Label></Dropdown.Item>
              <Dropdown.Item id="delete" textValue="Delete" variant="danger"><TrashBin className="size-4" /><Label>Delete</Label></Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Chip size="sm" color="accent" variant="soft">{fmtDate(m.created_at)}</Chip>
        <Chip size="sm" variant="secondary">{words.toLocaleString()} words</Chip>
        <Chip size="sm" variant="secondary">~{Math.max(1, Math.round(words / 150))} min</Chip>
        {m.updated_at && <Chip size="sm" variant="secondary">Continued {fmtDate(m.updated_at)}</Chip>}
      </div>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        <Button size="lg" fullWidth onPress={() => go(`#/m/${m.id}/add`)}>
          <Plus /> Continue this meeting
        </Button>
        <Button size="lg" fullWidth variant="secondary" onPress={whatsapp}>
          <Comment className="text-[#25d366]" /> Send to WhatsApp
        </Button>
      </div>

      <Tabs className="mt-6" selectedKey={tab} onSelectionChange={(k) => setTab(k as 'notes' | 'transcript')}>
        <Tabs.ListContainer>
          <Tabs.List aria-label="View">
            <Tabs.Tab id="notes">Notes<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="transcript">Transcript<Tabs.Indicator /></Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="notes" className="pt-4">
          <Card variant="secondary" className="mb-3">
            <Card.Content className="flex items-end gap-3">
              <StylePicker label="Rewrite notes as" value={style} onChange={setStyle} className="flex-1" />
              <Button variant="secondary" isDisabled={rewriting} onPress={rewrite}>
                {rewriting ? <Spinner size="sm" color="current" /> : <ArrowRotateLeft />} Rewrite
              </Button>
            </Card.Content>
          </Card>
          <Card>
            <Card.Content><Notes text={m.notes} /></Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="transcript" className="pt-4">
          <Card>
            <Card.Content className="leading-relaxed whitespace-pre-wrap">{m.transcript}</Card.Content>
          </Card>
        </Tabs.Panel>
      </Tabs>

      <section className="mt-8">
        <h2 className="mb-3 text-xs font-bold tracking-widest text-muted uppercase">Ask about this meeting</h2>
        <form onSubmit={ask} className="flex items-end gap-2">
          <TextField className="flex-1" value={question} onChange={setQuestion} aria-label="Question" fullWidth>
            <Input placeholder="e.g. What did we decide about launch?" maxLength={500} />
          </TextField>
          <Button type="submit" isIconOnly aria-label="Ask" isDisabled={!question.trim()}>
            <PaperPlane />
          </Button>
        </form>
        <div className="mt-3 grid gap-2.5">
          {qa.map((x, i) => (
            <Card key={`${x.q}-${i}`} variant="secondary">
              <Card.Content>
                <p className="font-semibold">{x.q}</p>
                {x.a === null
                  ? <p className="mt-1 flex items-center gap-2 text-muted"><Spinner size="sm" /> Thinking…</p>
                  : <p className={`mt-1 whitespace-pre-wrap ${x.failed ? 'text-danger' : ''}`}>{x.a}</p>}
              </Card.Content>
            </Card>
          ))}
        </div>
      </section>

      <Modal.Backdrop isOpen={renameOpen} onOpenChange={setRenameOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[400px]">
            <Modal.CloseTrigger />
            <Modal.Header><Modal.Heading>Rename meeting</Modal.Heading></Modal.Header>
            <Modal.Body>
              <TextField value={draftTitle} onChange={setDraftTitle} aria-label="Meeting title" fullWidth autoFocus>
                <Input maxLength={80} />
              </TextField>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="tertiary">Cancel</Button>
              <Button onPress={saveTitle}>Save</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <AlertDialog.Backdrop isOpen={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[400px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Delete this meeting?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>“{m.title}” and its transcript and notes will be removed permanently.</p>
            </AlertDialog.Body>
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
