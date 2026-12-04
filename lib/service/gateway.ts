import "server-only";
import { createStreamParser, type Usage } from "./openrouter-stream";

// The only place the app talks to the AI model (ADR-0005, ADR-0008).
// Server-only: the OpenRouter key is read here and never reaches the browser.
// Uses the built-in fetch, so there is no extra library to keep updated.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
const TIMEOUT_MS = 25_000; // under the route's maxDuration, so the user always gets a message

export type GatewayFailure = "config" | "http" | "timeout" | "stream" | "empty";

export class GatewayError extends Error {
  constructor(public readonly reason: GatewayFailure) {
    // Never include the key, the prompt or the provider's reply in the message.
    super("The answer service is not available right now.");
    this.name = "GatewayError";
  }
}

type StreamInput = {
  system: string;
  user: string;
  maxTokens?: number;
  /** Aborts the model call when the user leaves or the request ends. */
  signal?: AbortSignal;
  /** Short label for the log line, e.g. "explore". Never user text. */
  purpose: string;
};

/** Streams the model's answer as pieces of text. Throws GatewayError on any failure. */
export async function* streamAnswer(input: StreamInput): AsyncGenerator<string, void, undefined> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    console.error("gateway: OPENROUTER_API_KEY is not set");
    throw new GatewayError("config");
  }
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const started = Date.now();

  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "Career Coaching Chatbot",
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.2,
        max_tokens: input.maxTokens ?? 600,
        reasoning: { enabled: false }, // ADR-0008: reasoning off, so answers are fast and complete
        provider: { data_collection: "deny" }, // only providers that don't keep or train on prompts
        usage: { include: true }, // cost per call, for the budget log
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
      }),
    });
  } catch {
    throw new GatewayError(timeout.aborted ? "timeout" : "http");
  }

  if (!res.ok || !res.body) {
    // Status code only: the body can echo parts of the request.
    console.error(`gateway ${input.purpose}: HTTP ${res.status}`);
    await res.body?.cancel().catch(() => {});
    throw new GatewayError("http");
  }

  const parser = createStreamParser();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let usage: Usage | null = null;
  let finish = "none";
  let chars = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      const pieces = done ? parser.end() : parser.push(value);
      for (const piece of pieces) {
        if (piece.kind === "text") {
          chars += piece.text.length;
          yield piece.text;
        } else if (piece.kind === "usage") usage = piece.usage;
        else if (piece.kind === "finish") finish = piece.reason;
        else if (piece.kind === "error") {
          console.error(`gateway ${input.purpose}: stream error ${piece.code}`);
          throw new GatewayError("stream");
        }
      }
      if (done) break;
    }
  } catch (err) {
    if (err instanceof GatewayError) throw err;
    throw new GatewayError(timeout.aborted ? "timeout" : "stream");
  } finally {
    reader.cancel().catch(() => {});
    // Numbers only, for the cost and speed targets (NFRs). No prompt or answer text.
    console.info(
      `gateway ${input.purpose}: model=${model} ms=${Date.now() - started} finish=${finish} ` +
        `in=${usage?.promptTokens ?? "?"} out=${usage?.completionTokens ?? "?"} cost=${usage?.cost ?? "?"}`
    );
  }
  if (chars === 0) throw new GatewayError("empty");
  if (finish === "error") throw new GatewayError("stream");
}
