import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { CandidateProfile } from "@/models/CandidateProfile";
import { SavedStartup } from "@/models/SavedStartup";
import { EmailDraft } from "@/models/EmailDraft";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { calculateStartupMatch } from "@/lib/matching";
import { isGroqConfigured, isSmtpConfigured } from "@/lib/env";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { slug } = await context.params;
  await connectDB();

  const startup = await Startup.findOne({ slug }).lean();
  if (!startup) {
    return jsonError("Startup not found.", 404);
  }

  const [founders, profile, savedDoc, drafts] = await Promise.all([
    Founder.find({ startupId: startup._id }).lean(),
    CandidateProfile.findOne({ userId: session.userId }).lean(),
    SavedStartup.findOne({ userId: session.userId, startupId: startup._id }).lean(),
    EmailDraft.find({ userId: session.userId, startupId: startup._id })
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  const candidateInput = profile ?? {
    skills: [],
    desiredRoles: [],
    preferredIndustries: [],
    preferredLocations: [],
    workMode: "any" as const,
    location: null,
    projects: [],
    internships: [],
    experience: [],
    education: [],
  };

  const match = calculateStartupMatch(candidateInput, startup);

  return NextResponse.json({
    startup: {
      ...startup,
      _id: String(startup._id),
      isSaved: Boolean(savedDoc),
    },
    founders: founders.map((f) => ({
      ...f,
      _id: String(f._id),
      startupId: String(f.startupId),
    })),
    match,
    drafts: drafts.map((d) => ({
      ...d,
      _id: String(d._id),
      userId: String(d.userId),
      startupId: String(d.startupId),
      founderId: String(d.founderId),
    })),
    candidate: {
      email: session.email,
      fullName: profile?.fullName ?? session.name,
      desiredRoles: profile?.desiredRoles ?? [],
      skills: profile?.skills ?? [],
      projects: (profile?.projects ?? []).map((p) => ({
        title: p.title,
        technologies: p.technologies ?? [],
      })),
      profileCompletion: profile?.profileCompletion ?? 0,
    },
    capabilities: {
      groqConfigured: isGroqConfigured(),
      smtpConfigured: isSmtpConfigured(),
    },
  });
}

