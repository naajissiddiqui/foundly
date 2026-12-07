import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { EmailDraft } from "@/models/EmailDraft";
import { OutreachActivity } from "@/models/OutreachActivity";
import { isValidObjectId, jsonError, requireApiSession } from "@/lib/api-helpers";
import { generateEmailRequestSchema } from "@/lib/validators";
import { calculateStartupMatch } from "@/lib/matching";
import { generateOutreachEmail } from "@/lib/email-generator";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const rl = checkRateLimit(`email-gen:${session.userId}`, 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Email generation rate limit reached. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = generateEmailRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid generation parameters.", 400, parsed.error.flatten().fieldErrors);
    }

    const { startupId, founderId, targetFounderEmail, desiredRole, style, saveDraft, draftId } =
      parsed.data;
    if (!isValidObjectId(startupId) || !isValidObjectId(founderId)) {
      return jsonError("Invalid startup or founder identifier.", 400);
    }

    await connectDB();

    const [startup, founder, profile] = await Promise.all([
      Startup.findById(startupId).lean(),
      Founder.findOne({ _id: founderId, startupId }).lean(),
      CandidateProfile.findOne({ userId: session.userId }).lean(),
    ]);

    if (!startup || !founder) {
      return jsonError("Startup or founder not found.", 404);
    }

    const candidateProfile = profile ?? {
      fullName: session.name,
      email: session.email,
      location: null,
      headline: null,
      bio: null,
      linkedinUrl: null,
      portfolioUrl: null,
      education: [],
      skills: [],
      internships: [],
      experience: [],
      projects: [],
      achievements: [],
      desiredRoles: [desiredRole],
      preferredIndustries: [],
      preferredLocations: [],
      workMode: "any" as const,
    };

    const match = calculateStartupMatch(candidateProfile, startup);
    const cleanRole = sanitizeText(desiredRole, 140);

    const generated = await generateOutreachEmail({
      candidate: candidateProfile,
      startup,
      founder,
      match,
      desiredRole: cleanRole,
      style,
    });

    const founderEmails =
      founder.emails && founder.emails.length > 0
        ? founder.emails
        : founder.publicEmail
        ? [founder.publicEmail]
        : [];
    const normalizedRequestedEmail = targetFounderEmail?.trim().toLowerCase() ?? null;
    const resolvedFounderEmail =
      normalizedRequestedEmail && founderEmails.includes(normalizedRequestedEmail)
        ? normalizedRequestedEmail
        : founderEmails[0] ?? null;

    let savedDraft = null;
    if (saveDraft) {
      if (draftId && isValidObjectId(draftId)) {
        savedDraft = await EmailDraft.findOneAndUpdate(
          { _id: draftId, userId: session.userId },
          {
            $set: {
              founderId: founder._id,
              targetFounderEmail: resolvedFounderEmail,
              style,
              desiredRole: cleanRole,
              subject: generated.subject,
              body: generated.body,
              personalisationAngle: generated.personalisationAngle,
              personalisationReason: generated.personalisationReason,
              candidateFactsUsed: generated.candidateFactsUsed,
              companyFactsUsed: generated.companyFactsUsed,
              generationMethod: generated.generationMethod,
              modelUsed: generated.modelUsed,
            },
          },
          { returnDocument: "after" }
        ).lean();

        if (savedDraft) {
          await OutreachActivity.create({
            userId: session.userId,
            draftId: savedDraft._id,
            startupId: startup._id,
            founderId: founder._id,
            action: "email_regenerated",
            details: `Regenerated email draft for ${founder.fullName} at ${startup.name}.`,
            metadata: { style, generationMethod: generated.generationMethod },
          });
        }
      }

      if (!savedDraft) {
        const created = await EmailDraft.create({
          userId: session.userId,
          startupId: startup._id,
          founderId: founder._id,
          targetFounderEmail: resolvedFounderEmail,
          style,
          desiredRole: cleanRole,
          subject: generated.subject,
          body: generated.body,
          personalisationAngle: generated.personalisationAngle,
          personalisationReason: generated.personalisationReason,
          candidateFactsUsed: generated.candidateFactsUsed,
          companyFactsUsed: generated.companyFactsUsed,
          generationMethod: generated.generationMethod,
          modelUsed: generated.modelUsed,
          status: "draft",
        });
        savedDraft = created.toObject();

        await OutreachActivity.create({
          userId: session.userId,
          draftId: created._id,
          startupId: startup._id,
          founderId: founder._id,
          action: "draft_created",
          details: `Created email draft for ${founder.fullName} at ${startup.name}.`,
          metadata: { style, generationMethod: generated.generationMethod },
        });
      }
    }

    return NextResponse.json({
      generated,
      draft: savedDraft
        ? {
            ...savedDraft,
            _id: String(savedDraft._id),
            userId: String(savedDraft.userId),
            startupId: String(savedDraft.startupId),
            founderId: String(savedDraft.founderId),
          }
        : null,
    });
  } catch (err) {
    console.error("Email generation error:", err);
    return jsonError("Failed to generate outreach email.", 500);
  }
}

