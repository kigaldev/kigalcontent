/**
 * Validates that a user- or API-supplied URL uses an explicit http: or https: protocol.
 * Blocks javascript:, data:, vbscript:, file:, etc. to prevent XSS in href / window.open.
 */
export function toSafeHttpUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
