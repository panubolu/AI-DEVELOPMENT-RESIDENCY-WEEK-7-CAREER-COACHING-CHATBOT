// Reads OpenRouter's streaming response (OpenAI-style Server-Sent Events).
// Pure: no imports, so it can be unit-tested with `node --test`.
//
// The stream looks like:
//   : OPENROUTER PROCESSING                       <- comment, keeps the connection open
//   data: {"choices":[{"delta":{"content":"Hi"}}]}
//   data: {"choices":[{"delta":{}, "finish_reason":"stop"}], "usage":{...}}
//   data: [DONE]
// An error after streaming has started arrives as  data: {"error":{"message":"..."}}

export type Usage = {
  promptTokens: number;
  completionTokens: number;
  cost: number;
};

export type StreamPiece =
  | { kind: "text"; text: string }
  | { kind: "finish"; reason: string }
  | { kind: "usage"; usage: Usage }
  | { kind: "error"; code: string }
  | { kind: "done" };

type Chunk = {
  error?: { code?: number | string };
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
};

/** Feed it text as it arrives; it returns the complete pieces found so far. */
export function createStreamParser() {
  let buffer = "";

  function parseLine(line: string): StreamPiece[] {
    if (!line.startsWith("data:")) return []; // comments (":") and blank lines
    const payload = line.slice(5).trim();
    if (payload === "[DONE]") return [{ kind: "done" }];
    let chunk: Chunk;
    try {
      chunk = JSON.parse(payload);
    } catch {
      return [{ kind: "error", code: "bad_chunk" }];
    }
    if (chunk.error) return [{ kind: "error", code: String(chunk.error.code ?? "unknown") }];
    const pieces: StreamPiece[] = [];
    const choice = chunk.choices?.[0];
    const text = choice?.delta?.content;
    if (typeof text === "string" && text.length > 0) pieces.push({ kind: "text", text });
    if (choice?.finish_reason) pieces.push({ kind: "finish", reason: choice.finish_reason });
    if (chunk.usage) {
      pieces.push({
        kind: "usage",
        usage: {
          promptTokens: chunk.usage.prompt_tokens ?? 0,
          completionTokens: chunk.usage.completion_tokens ?? 0,
          cost: Number(chunk.usage.cost ?? 0),
        },
      });
    }
    return pieces;
  }

  return {
    push(text: string): StreamPiece[] {
      buffer += text;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? ""; // keep the unfinished last line for the next push
      return lines.flatMap(parseLine);
    },
    /** Call once the response has ended, for a last line without a newline. */
    end(): StreamPiece[] {
      const rest = buffer;
      buffer = "";
      return rest ? parseLine(rest) : [];
    },
  };
}
