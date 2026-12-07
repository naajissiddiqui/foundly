import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { User } from "@/models/User";
import { requireApiSession, jsonError } from "@/lib/api-helpers";
import { candidateProfileUpdateSchema } from "@/lib/validators";
import { sanitizeHttpUrl, sanitizeStringList, sanitizeText } from "@/lib/sanitize";
import { calculateProfileCompletion } from "@/lib/profile-completion";

export async function GET() {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  await connectDB();
  let profile = await CandidateProfile.findOne({ userId: session.userId }).lean();
  if (!profile) {
    const created = await CandidateProfile.create({
      userId: session.userId,
      fullName: session.name,
      email: session.email,
      profileCompletion: calculateProfileCompletion({
        fullName: session.name,
        email: session.email,
      }),
    });
    profile = created.toObject();
  }

  return NextResponse.json({ profile });
}

export async function PUT(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as unknown;
    const parsed = candidateProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid profile data.", 400, parsed.error.flatten().fieldErrors);
    }

    const data = parsed.data;
    const cleaned = {
      fullName: sanitizeText(data.fullName, 120),
      email: data.email.toLowerCase(),
      location: data.location ? sanitizeText(data.location, 120) : null,
      linkedinUrl: sanitizeHttpUrl(data.linkedinUrl),
      portfolioUrl: sanitizeHttpUrl(data.portfolioUrl),
      headline: data.headline ? sanitizeText(data.headline, 200) : null,
      bio: data.bio ? sanitizeText(data.bio, 1500) : null,
      education: data.education.map((e) => ({
        college: sanitizeText(e.college, 200),
        degree: sanitizeText(e.degree, 150),
        fieldOfStudy: e.fieldOfStudy ? sanitizeText(e.fieldOfStudy, 150) : null,
        startYear: e.startYear ?? null,
        graduationYear: e.graduationYear ?? null,
        status: e.status ?? null,
        academicInfo: e.academicInfo ? sanitizeText(e.academicInfo, 300) : null,
      })),
      skills: sanitizeStringList(data.skills, 50, 60),
      internships: data.internships.map((item) => ({
        company: sanitizeText(item.company, 160),
        role: sanitizeText(item.role, 160),
        duration: item.duration ? sanitizeText(item.duration, 100) : null,
        description: item.description ? sanitizeText(item.description, 1200) : null,
      })),
      experience: data.experience.map((item) => ({
        company: sanitizeText(item.company, 160),
        role: sanitizeText(item.role, 160),
        duration: item.duration ? sanitizeText(item.duration, 100) : null,
        description: item.description ? sanitizeText(item.description, 1200) : null,
      })),
      projects: data.projects.map((p) => ({
        title: sanitizeText(p.title, 160),
        description: sanitizeText(p.description, 1200),
        technologies: sanitizeStringList(p.technologies, 20, 60),
        url: sanitizeHttpUrl(p.url),
      })),
      achievements: sanitizeStringList(data.achievements, 15, 300),
      desiredRoles: sanitizeStringList(data.desiredRoles, 15, 100),
      preferredIndustries: sanitizeStringList(data.preferredIndustries, 15, 100),
      preferredLocations: sanitizeStringList(data.preferredLocations, 15, 100),
      workMode: data.workMode,
      preferredStages: sanitizeStringList(data.preferredStages, 10, 60),
      onboardingCompleted: data.onboardingCompleted ?? true,
    };

    const profileCompletion = calculateProfileCompletion(cleaned);

    await connectDB();

    const updated = await CandidateProfile.findOneAndUpdate(
      { userId: session.userId },
      {
        $set: {
          ...cleaned,
          profileCompletion,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    await User.updateOne({ _id: session.userId }, { $set: { name: cleaned.fullName } });

    return NextResponse.json({ profile: updated });
  } catch (err) {
    console.error("Profile update error:", err);
    return jsonError("Unable to save profile.", 500);
  }
}

