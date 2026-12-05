export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const fmtClock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Turns the notes into a WhatsApp-friendly message, capped so it fits one message. */
export function whatsappText(title: string, when: string, body: string, link: string): string {
  const head = `*${title}*\n${when}\n\n`;
  const tail = `\n\nFull meeting: ${link}`;
  let out = body
    .replace(/^#{1,6}\s*(.+)$/gm, '*$1*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim();
  const room = 3500 - head.length - tail.length;
  if (out.length > room) {
    const cut = out.lastIndexOf('\n', room - 2);
    out = out.slice(0, cut > room / 2 ? cut : room - 1).trimEnd() + '\n…';
  }
  return head + out + tail;
}
