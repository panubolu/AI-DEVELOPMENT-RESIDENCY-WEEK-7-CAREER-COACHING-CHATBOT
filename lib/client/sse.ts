// Reads the labelled Server-Sent Events that /api/chat streams (see lib/service/events.ts).
// Pure, so it can be unit-tested with `node --test`.
//
// The stream comes from our own server, but it is still checked: only known event types with
// the expected field types are passed on, so a broken or unexpected frame can never reach the screen.

import type { CareerCard, ChatEvent, Option, Section, Source } from "../service/events.ts";
import type { FitAnswers } from "../service/fit.ts";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";

function options(v: unknown): Option[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.filter(
    (o): o is Option =>
      isObject(o) &&
      isString(o.label) &&
      (o.request === undefined || isObject(o.request)) &&
      (o.start === undefined || o.start === "explore" || o.start === "experience" || o.start === "fit")
  );
  return list.length === v.length ? list : null;
}

function sources(v: unknown): Source[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.filter(
    (s): s is Source =>
      isObject(s) &&
      isString(s.publisher) &&
      isString(s.label) &&
      (s.note === undefined || isString(s.note)) &&
      (s.url === undefined || (isString(s.url) && s.url.startsWith("https://")))
  );
  return list.length === v.length ? list : null;
}

const CODE = /^\d{2}-\d{4}\.\d{2}$/;

const isLabelled = (d: unknown): d is { label: string; text: string } => isObject(d) && isString(d.label) && isString(d.text);

function careers(v: unknown): CareerCard[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const list = v.filter(
    (c): c is CareerCard =>
      isObject(c) &&
      isString(c.code) &&
      CODE.test(c.code) &&
      isString(c.title) &&
      (c.summary === null || isString(c.summary)) &&
      Array.isArray(c.details) &&
      c.details.every(isLabelled)
  );
  // Copy only the known fields, so nothing unexpected reaches the screen.
  return list.length === v.length
    ? list.map((c) => ({
        code: c.code,
        title: c.title,
        summary: c.summary,
        details: c.details.map((d) => ({ label: d.label, text: d.text })),
      }))
    : null;
}

function sections(v: unknown): Section[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const list = v.filter(
    (s): s is Section => isObject(s) && isString(s.title) && Array.isArray(s.items) && s.items.length > 0 && s.items.every(isString)
  );
  return list.length === v.length ? list.map((s) => ({ title: s.title, items: [...s.items] })) : null;
}

/** One event from its name and JSON data, or null if it isn't one we know. */
export function toEvent(type: string, data: unknown): ChatEvent | null {
  if (!isObject(data)) return null;
  switch (type) {
    case "status":
    case "notice":
      return isString(data.message) ? { type, message: data.message } : null;
    case "text":
      return isString(data.delta) ? { type, delta: data.delta } : null;
    case "replace":
      return isString(data.text) ? { type, text: data.text } : null;
    case "choices": {
      const list = options(data.options);
      return isString(data.question) && list ? { type, question: data.question, options: list } : null;
    }
    case "next_steps": {
      const list = options(data.options);
      return list ? { type, options: list } : null;
    }
    case "sources": {
      const list = sources(data.sources);
      return list ? { type, sources: list } : null;
    }
    case "sections": {
      const list = sections(data.sections);
      return list ? { type, sections: list } : null;
    }
    case "cards": {
      // The answers go back to the server unchanged, and the server checks them again (chat-request.ts).
      const list = careers(data.careers);
      const answers = data.answers === null || isObject(data.answers) ? (data.answers as FitAnswers | null) : undefined;
      const past = data.past_code === null || (isString(data.past_code) && CODE.test(data.past_code)) ? data.past_code : undefined;
      return list && answers !== undefined && past !== undefined ? { type, careers: list, answers, past_code: past } : null;
    }
    case "done":
      return { type };
    case "error":
      return isString(data.message) ? { type, message: data.message, retry: data.retry === true } : null;
    default:
      return null;
  }
}

/** One SSE frame ("event: x\ndata: {...}") as an event, or null. */
export function parseFrame(frame: string): ChatEvent | null {
  let type = "message";
  const data: string[] = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith("event:")) type = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return null;
  try {
    return toEvent(type, JSON.parse(data.join("\n")));
  } catch {
    return null;
  }
}

/** Every event in the response body, in order, as the bytes arrive. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder(); // { stream: true } keeps a character split across chunks whole
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, "");
        const event = parseFrame(frame);
        if (event) yield event;
      }
    }
    buffer += decoder.decode();
    const last = buffer.trim() ? parseFrame(buffer) : null;
    if (last) yield last;
  } finally {
    reader.releaseLock();
  }
}
