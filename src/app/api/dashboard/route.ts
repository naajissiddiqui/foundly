import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { SavedStartup } from "@/models/SavedStartup";
import { EmailDraft } from "@/models/EmailDraft";
import { OutreachActivity } from "@/models/OutreachActivity";
import { requireApiSession } from "@/lib/api-helpers";
import { calculateStartupMatch } from "@/lib/matching";

export async function GET() {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  await connectDB();

  const [profile, startups, founders, savedCount, drafts, ongoingDrafts, recentActivities] =
    await Promise.all([
      CandidateProfile.findOne({ userId: session.userId }).lean(),
      Startup.find({}).lean(),
      Founder.find({}).lean(),
      SavedStartup.countDocuments({ userId: session.userId }),
      EmailDraft.find({ userId: session.userId }).select("status").lean(),
      EmailDraft.find({ userId: session.userId, status: { $ne: "archived" } })
        .populate("startupId", "name slug industry")
        .populate("founderId", "fullName designation")
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      OutreachActivity.find({ userId: session.userId })
        .populate("startupId", "name slug")
        .populate("founderId", "fullName")
        .sort({ createdAt: -1 })
        .limit(8)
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

  const foundersByStartup = new Map<string, number>();
  for (const f of founders) {
    const key = String(f.startupId);
    foundersByStartup.set(key, (foundersByStartup.get(key) ?? 0) + 1);
  }

  const scoredStartups = startups
    .map((s) => ({
      _id: String(s._id),
      name: s.name,
      slug: s.slug,
      industry: s.industry,
      website: s.website,
      location: s.location,
      fundingStage: s.fundingStage,
      technologies: s.technologies,
      description: s.description,
      founderCount: foundersByStartup.get(String(s._id)) ?? 0,
      match: calculateStartupMatch(candidateInput, s),
    }))
    .sort((a, b) => b.match.totalScore - a.match.totalScore);

  const strongMatchesCount = scoredStartups.filter((s) => s.match.totalScore >= 70).length;
  const goodMatchesCount = scoredStartups.filter((s) => s.match.totalScore >= 50).length;

  const statusCounts = {
    draft: 0,
    ready_to_test: 0,
    test_sent: 0,
    replied: 0,
    follow_up_due: 0,
    archived: 0,
  };
  for (const d of drafts) {
    if (d.status in statusCounts) {
      statusCounts[d.status as keyof typeof statusCounts] += 1;
    }
  }

  return NextResponse.json({
    user: {
      name: profile?.fullName ?? session.name,
      email: session.email,
    },
    stats: {
      profileCompletion: profile?.profileCompletion ?? 0,
      onboardingCompleted: profile?.onboardingCompleted ?? false,
      strongMatches: strongMatchesCount,
      goodMatches: goodMatchesCount,
      matchedStartups: goodMatchesCount,
      totalStartups: startups.length,
      savedStartups: savedCount,
      draftEmails: statusCounts.draft + statusCounts.ready_to_test,
      testEmailsSent: statusCounts.test_sent,
      totalOutreach: drafts.length,
    },
    recommendedStartups: scoredStartups.slice(0, 5),
    ongoingOutreach: ongoingDrafts.map((d) => ({
      _id: String(d._id),
      status: d.status,
      smtpSendStatus: d.smtpSendStatus ?? null,
      lastTestRecipient: d.lastTestRecipient ?? null,
      lastTestSentAt: d.lastTestSentAt ?? null,
      followUpDate: d.followUpDate ?? null,
      updatedAt: d.updatedAt,
      desiredRole: d.desiredRole,
      subject: d.subject,
      startup: d.startupId,
      founder: d.founderId,
    })),
    recentActivities: recentActivities.map((a) => ({
      _id: String(a._id),
      action: a.action,
      details: a.details,
      createdAt: a.createdAt,
      startupId: a.startupId,
      founderId: a.founderId,
    })),
  });
}
