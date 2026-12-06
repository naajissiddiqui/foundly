import nodemailer from "nodemailer";
import { getEnv, isSmtpConfigured } from "./env";
import { escapeHtml } from "./sanitize";

/**
 * Hardcoded, non-negotiable test-only recipient.
 * Foundly never sends emails to founders, startups, or arbitrary client-supplied addresses.
 */
export const FIXED_TEST_RECIPIENT = "naajissiddiqui123@gmail.com";

export type MailErrorCode =
  | "RECIPIENT_VIOLATION"
  | "SMTP_NOT_CONFIGURED"
  | "SMTP_AUTH_FAILED"
  | "SMTP_CONNECTION_FAILED"
  | "SMTP_TIMEOUT"
  | "SMTP_REJECTED"
  | "SMTP_SEND_FAILED";

export class MailSendError extends Error {
  readonly code: MailErrorCode;
  readonly statusCode: number;

  constructor(code: MailErrorCode, message: string, statusCode = 500) {
    super(message);
    this.name = "MailSendError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface SendTestEmailParams {
  requestedRecipient?: string | null;
  cc?: unknown;
  bcc?: unknown;
  subject: string;
  body: string;
  startupName: string;
  founderName: string;
  senderName: string;
  senderEmail: string;
}

export interface SendTestEmailResult {
  deliveredToSmtp: true;
  mode: "smtp";
  recipient: typeof FIXED_TEST_RECIPIENT;
  messageId: string | null;
  accepted: string[];
  note: string;
}

/**
 * Validates that a client payload did not try to supply CC, BCC, or a non-permitted recipient.
 * Always resolves strictly to FIXED_TEST_RECIPIENT.
 */
export function enforceFixedTestRecipient(input: {
  to?: unknown;
  recipient?: unknown;
  recipientEmail?: unknown;
  cc?: unknown;
  bcc?: unknown;
}): typeof FIXED_TEST_RECIPIENT {
  if (input.cc !== undefined && input.cc !== null && String(input.cc).trim() !== "") {
    throw new MailSendError(
      "RECIPIENT_VIOLATION",
      "CC addresses are prohibited. Test emails can only be sent to naajissiddiqui123@gmail.com.",
      403
    );
  }
  if (input.bcc !== undefined && input.bcc !== null && String(input.bcc).trim() !== "") {
    throw new MailSendError(
      "RECIPIENT_VIOLATION",
      "BCC addresses are prohibited. Test emails can only be sent to naajissiddiqui123@gmail.com.",
      403
    );
  }

  for (const candidate of [input.to, input.recipient, input.recipientEmail]) {
    if (candidate === undefined || candidate === null) continue;
    const normalized = String(candidate).trim().toLowerCase();
    if (normalized && normalized !== FIXED_TEST_RECIPIENT) {
      throw new MailSendError(
        "RECIPIENT_VIOLATION",
        `Recipient restricted: test emails may ONLY be sent to ${FIXED_TEST_RECIPIENT}.`,
        403
      );
    }
  }

  const envRecipient = getEnv().TEST_EMAIL_RECIPIENT?.trim().toLowerCase();
  if (envRecipient && envRecipient !== FIXED_TEST_RECIPIENT) {
    throw new MailSendError(
      "RECIPIENT_VIOLATION",
      `Server TEST_EMAIL_RECIPIENT misconfiguration: only ${FIXED_TEST_RECIPIENT} is permitted.`,
      500
    );
  }

  return FIXED_TEST_RECIPIENT;
}

function classifyNodemailerError(err: unknown): MailSendError {
  if (err instanceof MailSendError) return err;

  const nodeErr = err as { code?: string; responseCode?: number; message?: string };
  const code = (nodeErr?.code || "").toUpperCase();
  const msg = nodeErr?.message || "SMTP request failed";

  if (code === "EAUTH" || nodeErr?.responseCode === 535) {
    return new MailSendError(
      "SMTP_AUTH_FAILED",
      "SMTP authentication failed. Verify SMTP_USER and SMTP_PASS (use an App Password for Gmail).",
      502
    );
  }
  if (code === "ETIMEDOUT" || code === "ESOCKET" || /timeout/i.test(msg)) {
    return new MailSendError(
      "SMTP_TIMEOUT",
      "SMTP server connection timed out. Check SMTP_HOST, SMTP_PORT, and firewall rules.",
      504
    );
  }
  if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "EHOSTUNREACH") {
    return new MailSendError(
      "SMTP_CONNECTION_FAILED",
      "Could not connect to the configured SMTP server. Check SMTP_HOST and SMTP_PORT.",
      502
    );
  }

  return new MailSendError(
    "SMTP_SEND_FAILED",
    "Failed to send test email via SMTP. Check your SMTP configuration and try again.",
    502
  );
}

/**
 * Sends a test email strictly to FIXED_TEST_RECIPIENT (naajissiddiqui123@gmail.com) via Nodemailer.
 * Requires valid SMTP credentials and never accepts arbitrary recipients, CC, or BCC.
 */
export async function sendSafeTestEmail(
  params: SendTestEmailParams
): Promise<SendTestEmailResult> {
  const recipient = enforceFixedTestRecipient({
    recipientEmail: params.requestedRecipient,
    cc: params.cc,
    bcc: params.bcc,
  });

  if (!isSmtpConfigured()) {
    throw new MailSendError(
      "SMTP_NOT_CONFIGURED",
      "SMTP credentials are not configured (SMTP_HOST, SMTP_USER, SMTP_PASS). Configure them in .env.local or copy the email instead.",
      503
    );
  }

  const env = getEnv();
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: env.SMTP_SECURE ?? false,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const testSubject = `[Foundly Test] ${params.subject}`;
  const bannerText = [
    "--- FOUNDLY TEST-ONLY EMAIL ---",
    `Prepared by: ${params.senderName} (${params.senderEmail})`,
    `Draft context: ${params.founderName} at ${params.startupName}`,
    `Fixed test recipient: ${recipient}`,
    "Note: Foundly never sends emails directly to startup founders.",
    "-------------------------------",
    "",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #171717; max-width: 640px; line-height: 1.6;">
      <div style="background: #f5f5f5; border: 1px solid #e5e5e5; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; color: #525252;">
        <strong>Foundly Test-Only Email</strong><br />
        Prepared by <strong>${escapeHtml(params.senderName)}</strong> (${escapeHtml(params.senderEmail)}) for draft review.<br />
        Intended founder context: <strong>${escapeHtml(params.founderName)}</strong> at <strong>${escapeHtml(params.startupName)}</strong>.<br />
        Strictly delivered to fixed test inbox: <strong>${escapeHtml(recipient)}</strong>.
      </div>
      <div style="white-space: pre-wrap; font-size: 15px;">${escapeHtml(params.body)}</div>
    </div>
  `;

  try {
    await transporter.verify();

    const info = await transporter.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      to: recipient,
      subject: testSubject,
      text: `${bannerText}${params.body}`,
      html: htmlBody,
    });

    const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected.map(String) : [];

    if (
      rejected.length > 0 ||
      !accepted.some((addr) => addr.toLowerCase().includes(recipient))
    ) {
      throw new MailSendError(
        "SMTP_REJECTED",
        `SMTP server rejected delivery to ${recipient}.`,
        502
      );
    }

    return {
      deliveredToSmtp: true,
      mode: "smtp",
      recipient,
      messageId: info.messageId || null,
      accepted,
      note: `SMTP server accepted test email for ${recipient}${
        info.messageId ? ` (Message ID: ${info.messageId})` : ""
      }. Check your inbox (and spam folder) to verify final receipt.`,
    };
  } catch (err) {
    throw classifyNodemailerError(err);
  }
}
