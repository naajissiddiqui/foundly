import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { EmailDraft } from "@/models/EmailDraft";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { OutreachActivity } from "@/models/OutreachActivity";
import { isValidObjectId, jsonError, requireApiSession } from "@/lib/api-helpers";
import { testSendSchema } from "@/lib/validators";
import {
  enforceFixedTestRecipient,
  FIXED_TEST_RECIPIENT,
  MailSendError,
  sendSafeTestEmail,
} from "@/lib/mailer";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";

export async function handleTestEmailSend(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const rl = checkRateLimit(`email-send:${session.userId}`, 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Test send rate limit reached. Please wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let rawBody: Record<string, unknown>;
  try {
    const parsedJson = (await request.json()) as unknown;
    if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
      return jsonError("Invalid JSON request body.", 400);
    }
    rawBody = parsedJson as Record<string, unknown>;
  } catch {
    return jsonError("Malformed JSON payload.", 400);
  }

  // Enforce fixed recipient & prohibit CC/BCC before everything else
  try {
    enforceFixedTestRecipient({
      to: rawBody.to,
      recipient: rawBody.recipient,
      recipientEmail: rawBody.recipientEmail,
      cc: rawBody.cc,
      bcc: rawBody.bcc,
    });
  } catch (err) {
    if (err instanceof MailSendError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return jsonError("Recipient validation failed.", 403);
  }

  const parsed = testSendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError("Invalid email send payload.", 400, parsed.error.flatten().fieldErrors);
  }

  const { draftId, subject, body: bodyOverride } = parsed.data;
  if (!isValidObjectId(draftId)) {
    return jsonError("Invalid draft ID.", 400);
  }

  await connectDB();
  const draft = await EmailDraft.findOne({ _id: draftId, userId: session.userId });
  if (!draft) {
    return jsonError("Draft not found.", 404);
  }

  const [startup, founder] = await Promise.all([
    Startup.findById(draft.startupId).select("name").lean(),
    Founder.findById(draft.founderId).select("fullName").lean(),
  ]);

  const finalSubject = subject ? sanitizeText(subject, 240) : draft.subject;
  const finalBody = bodyOverride ? sanitizeText(bodyOverride, 6000) : draft.body;

  if (finalSubject.trim().length < 3 || finalBody.trim().length < 10) {
    return jsonError("Subject and email body must not be empty.", 400);
  }

  try {
    const result = await sendSafeTestEmail({
      requestedRecipient: FIXED_TEST_RECIPIENT,
      subject: finalSubject,
      body: finalBody,
      startupName: startup?.name ?? "Startup",
      founderName: founder?.fullName ?? "Founder",
      senderName: session.name,
      senderEmail: session.email,
    });

    const now = new Date();
    draft.subject = finalSubject;
    draft.body = finalBody;
    draft.status = "test_sent";
    draft.lastTestSentAt = now;
    draft.testSendMode = "smtp";
    draft.lastTestRecipient = FIXED_TEST_RECIPIENT;
    draft.smtpSendStatus = "accepted";
    draft.lastSendError = null;
    draft.lastMessageId = result.messageId;
    await draft.save();

    await OutreachActivity.create({
      userId: session.userId,
      draftId: draft._id,
      startupId: draft.startupId,
      founderId: draft.founderId,
      action: "test_email_sent",
      details: `Test email accepted by SMTP for ${FIXED_TEST_RECIPIENT} (self-inbox only).`,
      metadata: {
        mode: "smtp",
        smtpStatus: "accepted",
        recipient: FIXED_TEST_RECIPIENT,
        subject: finalSubject,
        messageId: result.messageId,
        sentAt: now.toISOString(),
      },
    });

    return NextResponse.json({
      result,
      draft: {
        ...draft.toObject(),
        _id: String(draft._id),
        userId: String(draft.userId),
        startupId: String(draft.startupId),
        founderId: String(draft.founderId),
      },
    });
  } catch (err) {
    const mailErr =
      err instanceof MailSendError
        ? err
        : new MailSendError("SMTP_SEND_FAILED", "Unable to send test email via SMTP.", 502);

    const now = new Date();
    draft.subject = finalSubject;
    draft.body = finalBody;
    draft.lastTestRecipient = FIXED_TEST_RECIPIENT;
    draft.smtpSendStatus = "failed";
    draft.lastSendError = sanitizeText(mailErr.message, 500);
    await draft.save();

    await OutreachActivity.create({
      userId: session.userId,
      draftId: draft._id,
      startupId: draft.startupId,
      founderId: draft.founderId,
      action: "test_email_failed",
      details: "Test email send attempt failed.",
      metadata: {
        mode: "smtp",
        smtpStatus: "failed",
        errorCode: mailErr.code,
        errorDetails: mailErr.message,
        recipient: FIXED_TEST_RECIPIENT,
        subject: finalSubject,
        attemptedAt: now.toISOString(),
      },
    });

    return NextResponse.json(
      {
        error: mailErr.message,
        code: mailErr.code,
      },
      { status: mailErr.statusCode }
    );
  }
}

