// The labelled events that /api/chat streams to the browser (Server-Sent Events).
// Pure: no imports, so it can be unit-tested with `node --test`.
//
//   status   short progress line, sent within 1 second (NFR: progress < 1 s)
//   text     a piece of the answer as the model writes it
//   replace  the answer failed the grounding check: replace ALL answer text shown so far with this
//   notice   a fixed message from the app about a gap in the data (exact wording, never from the model)
//   sources  the records the answer was built from (O*NET, BLS)
//   done     the answer is complete
//   error    a friendly message; never internal details

export type Source = {
  /** e.g. "O*NET 31.0" or "BLS OEWS, May 2025" */
  publisher: string;
  /** e.g. "Registered Nurses (29-1141.00)" */
  label: string;
  /** Extra context, e.g. "Figures are for the wider BLS group ..." */
  note?: string;
  url?: string;
};

export type ChatEvent =
  | { type: "status"; message: string }
  | { type: "text"; delta: string }
  | { type: "replace"; text: string }
  | { type: "notice"; message: string }
  | { type: "sources"; sources: Source[] }
  | { type: "done" }
  | { type: "error"; message: string };

/** One SSE frame. JSON.stringify escapes line breaks, so `data:` is always a single line. */
export function encodeEvent(event: ChatEvent): string {
  const { type, ...data } = event;
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}
