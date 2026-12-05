import { InvalidInputError } from "@/lib/data/validate";
import { parseChatRequest } from "@/lib/service/chat-request";
import { encodeEvent, type ChatEvent } from "@/lib/service/events";
import { runChat } from "@/lib/service/chat";

// POST /api/chat: one chat turn, streamed as labelled Server-Sent Events (B1, B3).
// Body: see lib/service/chat-request.ts and docs/technical-architecture.md.
// Rate limiting (B4, ADR-0012) happens before this code runs: a Vercel Firewall rule on
// /api/chat answers 429, and the chat screen shows lib/client/chat-errors.ts's message.
// The OpenRouter key's credit limit caps spending even if that rule is missing.

export const maxDuration = 40; // seconds; routing times out at 10 and the answer at 25

const MAX_BODY_BYTES = 2_000;

function problem(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // Only this site's own pages may call the chat (blocks other websites using a visitor's browser).
  const origin = request.headers.get("origin");
  if (origin) {
    let sameSite = false;
    try {
      sameSite = new URL(origin).host === request.headers.get("host");
    } catch {}
    if (!sameSite) return problem(403, "Requests from other sites are not allowed.");
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return problem(415, "Send the request as JSON.");
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return problem(413, "The request is too large.");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return problem(413, "The request is too large.");

  let input;
  try {
    input = parseChatRequest(JSON.parse(raw));
  } catch (err) {
    if (err instanceof InvalidInputError) return problem(400, err.message);
    return problem(400, "The request is not valid JSON.");
  }

  // Stops the model call if the user closes the page or the stream is cancelled.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => {
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          abort.abort(); // the stream is closed: the user has gone
        }
      };
      try {
        for await (const event of runChat(input, abort.signal)) {
          if (abort.signal.aborted) break;
          send(event);
        }
      } catch (err) {
        // Log the error type only; the user gets a friendly message with no details.
        console.error("chat: unexpected error", err instanceof Error ? err.name : typeof err);
        if (!abort.signal.aborted) send({ type: "error", message: "Something went wrong. Please try again.", retry: true });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no", // tell proxies not to hold the stream back
      "X-Content-Type-Options": "nosniff",
    },
  });
}
