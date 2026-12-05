import "server-only";
import { createStreamParser, type Usage } from "./openrouter-stream";

// The only place the app talks to the AI model (ADR-0005, ADR-0008).
// Server-only: the OpenRouter key is read here and never reaches the browser.
// Uses the built-in fetch, so there is no extra library to keep updated.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
const TIMEOUT_MS = 25_000; // under the route's maxDuration, so the user always gets a message
const ROUTE_TIMEOUT_MS = 10_000; // routing is short; leaves time for the answer within maxDuration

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

/** One request to OpenRouter with the settings every call shares. Throws GatewayError. */
async function post(input: StreamInput, timeoutMs: number, extra: Record<string, unknown>) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    console.error("gateway: OPENROUTER_API_KEY is not set");
    throw new GatewayError("config");
  }
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const timeout = AbortSignal.timeout(timeoutMs);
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
        temperature: 0.2,
        max_tokens: input.maxTokens ?? 600,
        reasoning: { enabled: false }, // ADR-0008: reasoning off, so answers are fast and complete
        provider: { data_collection: "deny" }, // only providers that don't keep or train on prompts
        usage: { include: true }, // cost per call, for the budget log
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        ...extra,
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
  return { res, timeout, model, started };
}

/**
 * One structured (JSON) answer, used for routing typed questions (ADR-0004).
 * Returns the parsed JSON as `unknown`: the caller must validate it, like any outside input.
 */
export async function completeJson(
  input: StreamInput & { schemaName: string; schema: Record<string, unknown> }
): Promise<unknown> {
  const { res, timeout, model, started } = await post(input, ROUTE_TIMEOUT_MS, {
    response_format: { type: "json_schema", json_schema: { name: input.schemaName, strict: true, schema: input.schema } },
  });
  let body: { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } };
  try {
    body = await res.json();
  } catch {
    throw new GatewayError(timeout.aborted ? "timeout" : "stream");
  }
  console.info(
    `gateway ${input.purpose}: model=${model} ms=${Date.now() - started} ` +
      `in=${body.usage?.prompt_tokens ?? "?"} out=${body.usage?.completion_tokens ?? "?"} cost=${body.usage?.cost ?? "?"}`
  );
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new GatewayError("empty");
  try {
    return JSON.parse(content);
  } catch {
    throw new GatewayError("stream");
  }
}

/**
 * Streams the model's answer as pieces of text, then returns the finish reason
 * ("stop", or "length" when max_tokens cut the answer off). Throws GatewayError on any failure.
 */
export async function* streamAnswer(input: StreamInput): AsyncGenerator<string, string, undefined> {
  const { res, timeout, model, started } = await post(input, TIMEOUT_MS, { stream: true });
  if (!res.body) throw new GatewayError("http");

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
  return finish;
}
