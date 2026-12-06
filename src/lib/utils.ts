import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats an ISO/Date string unambiguously as "1 Dec 2026" (day + short month + 4-digit year).
 */
export function formatEditorialDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Formats a timestamp unambiguously with time, e.g. "1 Dec 2026, 21:30".
 */
export function formatEditorialDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Extracts a clean display label from a URL for compact source attribution.
 */
export function formatSourceLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
    const combined = `${host}${path}`;
    return combined.length > 48 ? `${combined.slice(0, 45)}...` : combined;
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/, "");
  }
}

/**
 * Formats an OutreachActivity record into clean, human-readable text without
 * leaking SMTP internals, raw message IDs, env variable names, or AI engine flags.
 */
export function formatActivityEvent(
  action: string,
  details?: string | null,
  context?: { founderName?: string | null; startupName?: string | null }
): string {
  const founder = context?.founderName?.trim();
  const targetSuffix = founder ? ` for ${founder}` : "";

  switch (action) {
    case "draft_created":
      return `Draft created${targetSuffix}`;
    case "email_regenerated":
      return `Draft regenerated${targetSuffix}`;
    case "draft_updated":
      return "Draft edited";
    case "test_email_sent":
      return "Email sent";
    case "test_email_failed":
    case "locally_tested":
      return "Email send attempt failed";
    case "note_added":
      return "Private outreach notes updated";
    case "draft_deleted":
      return "Draft removed";
    case "follow_up_scheduled": {
      if (details && /cleared/i.test(details)) {
        return "Follow-up reminder cleared";
      }
      // Rewrite numeric D/M/YYYY from legacy DB rows cleanly into "7 Dec 2026"
      const numericDateMatch = details?.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
      if (numericDateMatch) {
        const [, dayStr, monthStr, yearStr] = numericDateMatch;
        const parsed = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)));
        if (!Number.isNaN(parsed.getTime())) {
          return `Follow-up reminder scheduled for ${formatEditorialDate(parsed)}`;
        }
      }
      return details && !details.includes("/")
        ? details
        : "Follow-up reminder scheduled";
    }
    case "status_changed":
      if (details) {
        return details
          .replace(/ready to test/gi, "ready for test send")
          .replace(/test sent/gi, "test email sent");
      }
      return "Outreach status updated";
    default:
      return "Outreach activity updated";
  }
}

