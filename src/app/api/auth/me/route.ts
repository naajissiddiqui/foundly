import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { requireApiSession } from "@/lib/api-helpers";

export async function GET() {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  await connectDB();
  const profile = await CandidateProfile.findOne({ userId: session.userId })
    .select("fullName email profileCompletion onboardingCompleted resumeFileName")
    .lean();

  return NextResponse.json({
    user: {
      id: session.userId,
      name: session.name,
      email: session.email,
    },
    profile: profile ?? null,
  });
}

