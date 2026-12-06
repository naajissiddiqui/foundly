/**
 * Sanitizes plain text input by stripping ASCII control characters
 * (preserving tabs and newlines) and trimming outer whitespace.
 */
export function sanitizeText(value: string, maxLength = 5000): string {
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Sanitizes an array of string tags/skills, removing duplicates case-insensitively.
 */
export function sanitizeStringList(values: string[], maxItems = 50, maxLength = 120): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const cleaned = sanitizeText(raw, maxLength);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }

  return result;
}

/**
 * Validates and normalizes an optional HTTP/HTTPS URL, returning null if empty or invalid.
 */
export function sanitizeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Escapes HTML special characters for safe HTML email rendering.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

