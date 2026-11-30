/** Content-Security-Policy com nonce por requisição (sem 'unsafe-inline' em scripts). */
export function buildCsp(nonce: string, supabaseUrl: string, dev = false): string {
  const host = supabaseUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://${host}`,
    "font-src 'self' data:",
    `connect-src 'self' https://${host} wss://${host}`,
    "frame-src https://www.google.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
