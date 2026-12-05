// HTTP security headers for every response (G1, ADR-0015). Pure, so it can be unit-tested
// with `node --test`; next.config.ts applies it.
//
// Preeti's choice: a strict Content-Security-Policy that keeps the page pre-built (static).
// Only our own site may supply scripts, styles, images and fonts, and the page may only call
// our own /api/chat. Inline scripts and styles stay allowed ('unsafe-inline') because Next.js
// and MUI add them to every page; the strict-but-dynamic alternative (nonces) would make every
// page render per request. The risk is low here: answers are never rendered as HTML
// (lib/client/answer-text.ts) and the page loads no third-party scripts.

export type Header = { key: string; value: string };

export function contentSecurityPolicy(isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    // 'unsafe-eval' only in development (React's dev tools and fast refresh need it).
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // The chat calls only /api/chat on this site. Development also needs the reload socket.
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'", // no other site may show this app in a frame (clickjacking)
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(isDev: boolean): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    // Browsers must use HTTPS for two years (Vercel serves HTTPS only).
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" }, // older browsers' version of frame-ancestors
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The app needs no camera, microphone, location or ad-tracking topics.
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  ];
}
