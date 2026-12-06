import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { CandidateProfile } from "@/models/CandidateProfile";
import { SavedStartup } from "@/models/SavedStartup";
import { requireApiSession } from "@/lib/api-helpers";
import { calculateStartupMatch } from "@/lib/matching";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();
  const industry = (searchParams.get("industry") || "").trim();
  const location = (searchParams.get("location") || "").trim();
  const stage = (searchParams.get("stage") || "").trim();
  const size = (searchParams.get("size") || "").trim();
  const role = (searchParams.get("role") || "").trim().toLowerCase();
  const minMatch = Number(searchParams.get("minMatch") || 0);
  const savedOnly = searchParams.get("saved") === "true";
  const sort = searchParams.get("sort") || "match"; // match | alpha | recent
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(24, Math.max(1, Number(searchParams.get("pageSize") || 9)));

  await connectDB();

  const [profile, startups, founders, savedDocs] = await Promise.all([
    CandidateProfile.findOne({ userId: session.userId }).lean(),
    Startup.find({}).lean(),
    Founder.find({}).lean(),
    SavedStartup.find({ userId: session.userId }).select("startupId").lean(),
  ]);

  const savedSet = new Set(savedDocs.map((s) => String(s.startupId)));
  const foundersByStartup = new Map<string, typeof founders>();
  for (const founder of founders) {
    const key = String(founder.startupId);
    const list = foundersByStartup.get(key) ?? [];
    list.push(founder);
    foundersByStartup.set(key, list);
  }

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

  const enriched = startups.map((startup) => {
    const match = calculateStartupMatch(candidateInput, startup);
    const startupFounders = foundersByStartup.get(String(startup._id)) ?? [];
    return {
      ...startup,
      _id: String(startup._id),
      isSaved: savedSet.has(String(startup._id)),
      founders: startupFounders.map((f) => ({
        ...f,
        _id: String(f._id),
        startupId: String(f.startupId),
      })),
      match,
    };
  });

  // Collect filter facets from full dataset
  const facets = {
    industries: Array.from(new Set(startups.map((s) => s.industry))).sort(),
    locations: Array.from(new Set(startups.map((s) => s.location))).sort(),
    stages: Array.from(
      new Set(startups.map((s) => s.fundingStage).filter((v): v is string => Boolean(v)))
    ).sort(),
    sizes: Array.from(
      new Set(startups.map((s) => s.companySize).filter((v): v is string => Boolean(v)))
    ).sort(),
  };

  const filtered = enriched.filter((item) => {
    if (savedOnly && !item.isSaved) return false;
    if (industry && industry !== "all" && item.industry !== industry) return false;
    if (location && location !== "all" && item.location !== location) return false;
    if (stage && stage !== "all" && item.fundingStage !== stage) return false;
    if (size && size !== "all" && item.companySize !== size) return false;
    if (minMatch > 0 && item.match.totalScore < minMatch) return false;
    if (
      role &&
      role !== "all" &&
      !item.targetRoles.some((r) => r.toLowerCase().includes(role))
    ) {
      return false;
    }
    if (query) {
      const haystack = [
        item.name,
        item.description,
        item.industry,
        item.location,
        ...item.technologies,
        ...item.targetRoles,
        ...item.founders.map((f) => `${f.fullName} ${f.designation}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "alpha") {
      return a.name.localeCompare(b.name);
    }
    if (sort === "recent") {
      return (b.foundedYear ?? 0) - (a.foundedYear ?? 0);
    }
    if (b.match.totalScore !== a.match.totalScore) {
      return b.match.totalScore - a.match.totalScore;
    }
    return a.name.localeCompare(b.name);
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return NextResponse.json({
    items,
    pagination: {
      page: safePage,
      pageSize,
      total,
      totalPages,
    },
    facets,
    profileCompletion: profile?.profileCompletion ?? 0,
  });
}

