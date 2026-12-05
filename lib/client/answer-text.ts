// Turns an answer's text into simple blocks (paragraphs, bulleted and numbered lists, bold)
// that the chat screen renders as React elements. Pure, so it can be unit-tested with `node --test`.
//
// Security: this never produces HTML. Only "**bold**", "- " bullets and "1. " numbers are
// understood; everything else stays plain text, which React escapes. So answer text can
// never inject markup or scripts into the page (no dangerouslySetInnerHTML anywhere).

export type Inline = { text: string; bold: boolean };
/** A list item can have more than one line (the shortlist's "Why it fits" line). */
export type Item = Inline[][];
export type Block =
  | { kind: "p"; lines: Inline[][] }
  | { kind: "ul"; items: Item[] }
  | { kind: "ol"; start: number; items: Item[] };

/** "**bold** and plain" -> [{bold}, {plain}]. An unmatched "**" stays as plain text. */
export function inline(line: string): Inline[] {
  const parts: Inline[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let at = 0;
  for (const m of line.matchAll(re)) {
    if (m.index > at) parts.push({ text: line.slice(at, m.index), bold: false });
    parts.push({ text: m[1], bold: true });
    at = m.index + m[0].length;
  }
  if (at < line.length) parts.push({ text: line.slice(at), bold: false });
  return parts;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,2})[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // false after a blank line or a heading: the next line starts a new block

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) {
      open = false;
      continue;
    }
    const prev = open ? blocks.at(-1) : undefined;
    const bullet = raw.match(BULLET);
    const number = bullet ? null : raw.match(NUMBER);
    const heading = raw.match(HEADING);
    open = true;

    if (bullet) {
      if (prev?.kind === "ul") prev.items.push([inline(bullet[1])]);
      else blocks.push({ kind: "ul", items: [[inline(bullet[1])]] });
    } else if (number) {
      if (prev?.kind === "ol") prev.items.push([inline(number[2])]);
      else blocks.push({ kind: "ol", start: Number(number[1]), items: [[inline(number[2])]] });
    } else if (prev && prev.kind !== "p" && /^\s/.test(raw)) {
      // An indented line under a list item belongs to that item.
      prev.items[prev.items.length - 1].push(inline(raw.trim()));
    } else if (heading) {
      blocks.push({ kind: "p", lines: [[{ text: heading[1].replace(/\*\*/g, ""), bold: true }]] });
      open = false;
    } else if (prev?.kind === "p") {
      prev.lines.push(inline(raw.trim()));
    } else {
      blocks.push({ kind: "p", lines: [inline(raw.trim())] });
    }
  }
  return blocks;
}

/** The answer as plain text for "Copy" (bold marks removed). */
export function plainText(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").trim();
}
