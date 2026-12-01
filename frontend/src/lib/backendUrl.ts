export const DEFAULT_PRODUCTION_BACKEND_URL =
  "https://autonomous-content-engine-backend-production.up.railway.app";

export function normalizeBackendUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);
    url = `${isLocal ? "http" : "https"}://${url.replace(/^\/+/, "")}`;
  }
  return url.replace(/\/+$/, "").replace(/\/api\/v1$/, "").replace(/\/api$/, "");
}

export function resolveServerBackendBase(): string {
  return normalizeBackendUrl(
    process.env.NEXT_PUBLIC_API_URL ||
      process.env.BACKEND_URL ||
      (process.env.VERCEL ? DEFAULT_PRODUCTION_BACKEND_URL : "http://localhost:8000")
  );
}
