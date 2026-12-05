// The one error the AI gateway throws. In its own pure file so the answer step can be
// unit-tested with `node --test` (gateway.ts itself is server-only).

export type GatewayFailure = "config" | "http" | "timeout" | "stream" | "empty";

export class GatewayError extends Error {
  // Written out in full (no `constructor(public readonly reason)` shorthand), because
  // `node --test` only strips types and can't run that TypeScript-only syntax.
  readonly reason: GatewayFailure;

  constructor(reason: GatewayFailure) {
    // Never include the key, the prompt or the provider's reply in the message.
    super("The answer service is not available right now.");
    this.name = "GatewayError";
    this.reason = reason;
  }
}
