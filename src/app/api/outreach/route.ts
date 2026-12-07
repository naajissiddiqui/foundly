import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { EmailDraft } from "@/models/EmailDraft";
import { OutreachActivity } from "@/models/OutreachActivity";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { isValidObjectId, jsonError, requireApiSession } from "@/lib/api-helpers";
import { createDraftSchema } from "@/lib/validators";
import { sanitizeText } from "@/lib/sanitize";
import { isSmtpConfigured } from "@/lib/env";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "all";

  await connectDB();

  const filter: Record<string, unknown> = { userId: session.userId };
  if (status && status !== "all") {
    filter.status = status;
  }

  const [drafts, allDraftsForCounts, activities] = await Promise.all([
    EmailDraft.find(filter)
      .populate("startupId", "name slug industry location")
      .populate("founderId", "fullName designation emails publicEmail linkedinUrl")
      .sort({ updatedAt: -1 })
      .lean(),
    EmailDraft.find({ userId: session.userId }).select("status").lean(),
    OutreachActivity.find({ userId: session.userId })
      .populate("startupId", "name slug")
      .populate("founderId", "fullName")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  const counts = {
    all: allDraftsForCounts.length,
    draft: 0,
    ready_to_test: 0,
    test_sent: 0,
    replied: 0,
    follow_up_due: 0,
    archived: 0,
  };
  for (const d of allDraftsForCounts) {
    if (d.status in counts) {
      counts[d.status as keyof typeof counts] += 1;
    }
  }

  return NextResponse.json({
    drafts: drafts.map((d) => ({
      ...d,
      _id: String(d._id),
      userId: String(d.userId),
    })),
    counts,
    activities: activities.map((a) => ({
      ...a,
      _id: String(a._id),
    })),
    userEmail: session.email,
    smtpConfigured: isSmtpConfigured(),
  });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as unknown;
    const parsed = createDraftSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid draft payload.", 400, parsed.error.flatten().fieldErrors);
    }

    const data = parsed.data;
    if (!isValidObjectId(data.startupId) || !isValidObjectId(data.founderId)) {
      return jsonError("Invalid startup or founder ID.", 400);
    }

    await connectDB();
    const [startup, founder] = await Promise.all([
      Startup.findById(data.startupId).select("_id name").lean(),
      Founder.findOne({ _id: data.founderId, startupId: data.startupId })
        .select("_id fullName emails publicEmail")
        .lean(),
    ]);

    if (!startup || !founder) {
      return jsonError("Startup or founder not found.", 404);
    }

    const founderEmails =
      founder.emails && founder.emails.length > 0
        ? founder.emails
        : founder.publicEmail
        ? [founder.publicEmail]
        : [];
    const requestedEmail = data.targetFounderEmail?.trim().toLowerCase() ?? null;
    const resolvedEmail =
      requestedEmail && founderEmails.includes(requestedEmail)
        ? requestedEmail
        : founderEmails[0] ?? null;

    const draft = await EmailDraft.create({
      userId: session.userId,
      startupId: startup._id,
      founderId: founder._id,
      targetFounderEmail: resolvedEmail,
      style: data.style,
      desiredRole: sanitizeText(data.desiredRole, 140),
      subject: sanitizeText(data.subject, 240),
      body: sanitizeText(data.body, 6000),
      personalisationAngle: sanitizeText(data.personalisationAngle, 400),
      personalisationReason: sanitizeText(data.personalisationReason, 1000),
      candidateFactsUsed: (data.candidateFactsUsed ?? []).map((item) => sanitizeText(item, 300)),
      companyFactsUsed: (data.companyFactsUsed ?? []).map((item) => sanitizeText(item, 300)),
      generationMethod: data.generationMethod,
      modelUsed: data.modelUsed ?? null,
      status: data.status ?? "draft",
    });

    await OutreachActivity.create({
      userId: session.userId,
      draftId: draft._id,
      startupId: startup._id,
      founderId: founder._id,
      action: "draft_created",
      details: `Saved draft for ${founder.fullName} at ${startup.name}.`,
      metadata: { status: draft.status },
    });

    return NextResponse.json({ draft }, { status: 201 });
  } catch (err) {
    console.error("Create draft error:", err);
    return jsonError("Unable to save draft.", 500);
  }
}

