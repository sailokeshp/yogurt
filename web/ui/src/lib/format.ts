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

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** 06 DEC 2026 */
export const fmtStamp = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** 14:07 */
export const fmtTime = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

/** 793 -> 793, 18402 -> 18.4K */
export const fmtCount = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString());

export const minutesFor = (words: number) => Math.max(1, Math.round(words / 150));

export const pad = (n: number, len = 3) => String(n).padStart(len, '0');

/** Section label for a meeting list, from its last activity. */
export function groupLabel(ms: number): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  if (ms >= today) return 'TODAY';
  if (ms >= today - day) return 'YESTERDAY';
  if (ms >= today - 6 * day) return 'THIS WEEK';
  if (ms >= today - 30 * day) return 'THIS MONTH';
  return 'EARLIER';
}
