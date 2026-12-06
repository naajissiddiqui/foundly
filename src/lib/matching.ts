import type { ICandidateProfile } from "@/models/CandidateProfile";
import type { IStartup } from "@/models/Startup";

export interface MatchWeights {
  skillOverlap: number;
  roleAlignment: number;
  industryPreference: number;
  locationPreference: number;
  projectExperienceRelevance: number;
}

export const DEFAULT_MATCH_WEIGHTS: MatchWeights = {
  skillOverlap: 0.35,
  roleAlignment: 0.25,
  industryPreference: 0.15,
  locationPreference: 0.1,
  projectExperienceRelevance: 0.15,
};

export interface MatchFactorBreakdown {
  key: keyof MatchWeights;
  label: string;
  weightPercent: number;
  rawScore: number; // 0-100
  weightedPoints: number;
  matchedItems: string[];
  explanation: string;
}

export type MatchCategory =
  | "Strong match"
  | "Good match"
  | "Partial match"
  | "Low match";

export function getMatchCategory(score: number): MatchCategory {
  if (score >= 75) return "Strong match";
  if (score >= 55) return "Good match";
  if (score >= 35) return "Partial match";
  return "Low match";
}

export interface StartupMatchResult {
  startupId: string;
  slug: string;
  totalScore: number; // 0-100
  category: MatchCategory;
  breakdown: MatchFactorBreakdown[];
  summaryReason: string;
  missingDataHints: string[];
}

const SKILL_ALIASES: Record<string, string> = {
  js: "javascript",
  "javascript es6": "javascript",
  ts: "typescript",
  reactjs: "react",
  "react.js": "react",
  nextjs: "next.js",
  "next": "next.js",
  nodejs: "node.js",
  node: "node.js",
  expressjs: "express",
  "express.js": "express",
  postgres: "postgresql",
  mongo: "mongodb",
  tailwind: "tailwind css",
  tailwindcss: "tailwind css",
  k8s: "kubernetes",
  ml: "machine learning",
  ai: "artificial intelligence",
  llm: "llms",
  "large language models": "llms",
  genai: "llms",
  "generative ai": "llms",
  "natural language processing": "nlp",
  "computer vision": "computer vision",
  cv: "computer vision",
  golang: "go",
  rest: "rest apis",
  "restful apis": "rest apis",
  graphql: "graphql",
  aws: "aws",
  "amazon web services": "aws",
  gcp: "google cloud",
  docker: "docker",
  pytorch: "pytorch",
  tensorflow: "tensorflow",
  "react native": "react native",
  flutter: "flutter",
  "ruby on rails": "ruby on rails",
  ror: "ruby on rails",
  cpp: "c++",
  csharp: "c#",
  dotnet: ".net",
};

const RELATED_SKILL_CLUSTERS: string[][] = [
  ["react", "next.js", "typescript", "javascript", "tailwind css", "vue.js", "angular"],
  ["node.js", "typescript", "javascript", "express", "mongodb", "postgresql", "rest apis", "graphql"],
  ["python", "pytorch", "tensorflow", "machine learning", "deep learning", "nlp", "llms", "computer vision", "ai agents"],
  ["go", "java", "microservices", "kafka", "postgresql", "mysql", "clickhouse", "kubernetes", "docker"],
  ["aws", "docker", "kubernetes", "terraform", "linux", "mlops", "gpu cloud"],
  ["react native", "flutter", "kotlin", "swift", "android"],
  ["data science", "data analyst", "python", "sql", "postgresql", "clickhouse", "analytics"],
];

export function normalizeSkill(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return SKILL_ALIASES[cleaned] ?? cleaned;
}

function areSkillsRelated(a: string, b: string): boolean {
  if (a === b) return false;
  return RELATED_SKILL_CLUSTERS.some((cluster) => cluster.includes(a) && cluster.includes(b));
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function extractCity(location: string): string {
  const lower = location.toLowerCase();
  if (lower.includes("bengaluru") || lower.includes("bangalore")) return "bengaluru";
  if (lower.includes("mumbai")) return "mumbai";
  if (lower.includes("gurugram") || lower.includes("gurgaon") || lower.includes("ncr") || lower.includes("delhi") || lower.includes("noida")) {
    return "delhi-ncr";
  }
  if (lower.includes("hyderabad")) return "hyderabad";
  if (lower.includes("chennai")) return "chennai";
  if (lower.includes("pune")) return "pune";
  if (lower.includes("surat")) return "surat";
  return lower.split(",")[0]?.trim() || lower;
}

function tokenizeKeywords(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9.+#/\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  return new Set(tokens);
}

export type CandidateMatchInput = Pick<
  ICandidateProfile,
  | "skills"
  | "desiredRoles"
  | "preferredIndustries"
  | "preferredLocations"
  | "workMode"
  | "location"
  | "projects"
  | "internships"
  | "experience"
  | "education"
>;

export type StartupMatchInput = Pick<
  IStartup,
  | "_id"
  | "slug"
  | "name"
  | "description"
  | "industry"
  | "location"
  | "technologies"
  | "targetRoles"
  | "fundingStage"
>;

function extractProductFocus(description: string): string {
  const cleaned = description
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const firstClause = cleaned.split(/[.;]/)[0] ?? cleaned;
  const trimmedClause = firstClause
    .replace(/^(is an?|the|an?|full-stack|leading|india's|indian)\s+/i, "")
    .trim();
  if (!trimmedClause) return "its core engineering platform";
  const words = trimmedClause.split(/\s+/).slice(0, 7).join(" ");
  return words.charAt(0).toLowerCase() + words.slice(1);
}

export function calculateStartupMatch(
  candidate: CandidateMatchInput,
  startup: StartupMatchInput,
  weights: MatchWeights = DEFAULT_MATCH_WEIGHTS
): StartupMatchResult {
  const missingDataHints: string[] = [];

  // 1. Technical / functional skill overlap (35%)
  const candidateSkills = (candidate.skills ?? []).map(normalizeSkill);
  const startupTech = (startup.technologies ?? []).map(normalizeSkill);
  let skillRaw = 0;
  const matchedSkills: string[] = [];
  const relatedSkills: string[] = [];

  if (candidateSkills.length === 0) {
    missingDataHints.push("Add skills to your profile to unlock accurate technical matching.");
  } else if (startupTech.length > 0) {
    let earnedUnits = 0;
    for (const tech of startupTech) {
      if (candidateSkills.includes(tech)) {
        earnedUnits += 1;
        matchedSkills.push(tech);
      } else if (candidateSkills.some((cs) => areSkillsRelated(cs, tech))) {
        earnedUnits += 0.5;
        relatedSkills.push(tech);
      }
    }
    // Denominator uses startup stack size capped at 6 so rich stacks aren't penalized unfairly
    const denominator = Math.min(Math.max(startupTech.length, 1), 6);
    skillRaw = Math.min(100, Math.round((earnedUnits / denominator) * 100));
  }

  const skillExplanation =
    candidateSkills.length === 0
      ? "No candidate skills provided yet."
      : matchedSkills.length > 0
      ? `Direct overlap on ${matchedSkills.slice(0, 4).join(", ")}${
          relatedSkills.length > 0 ? ` plus related stack (${relatedSkills.slice(0, 2).join(", ")})` : ""
        }.`
      : relatedSkills.length > 0
      ? `Related stack alignment with ${relatedSkills.slice(0, 3).join(", ")}.`
      : `No direct overlap yet between your listed skills and ${startup.name}'s stack (${startup.technologies.slice(0, 4).join(", ")}).`;

  // 2. Desired role alignment (25%)
  const desiredRoles = (candidate.desiredRoles ?? []).map(normalizeToken);
  const targetRoles = (startup.targetRoles ?? []).map(normalizeToken);
  let roleRaw = 0;
  const matchedRoles: string[] = [];

  if (desiredRoles.length === 0) {
    missingDataHints.push("Select desired roles to measure functional role alignment.");
  } else if (targetRoles.length > 0) {
    let bestScore = 0;
    for (const desired of desiredRoles) {
      const desiredWords = Array.from(tokenizeKeywords(desired)).filter(
        (w) => !["engineer", "developer", "intern", "associate", "lead"].includes(w)
      );
      for (const target of targetRoles) {
        if (desired === target) {
          bestScore = 100;
          matchedRoles.push(target);
        } else if (desired.includes(target) || target.includes(desired)) {
          bestScore = Math.max(bestScore, 90);
          matchedRoles.push(target);
        } else if (
          desiredWords.length > 0 &&
          desiredWords.some((w) => target.includes(w))
        ) {
          bestScore = Math.max(bestScore, 70);
          matchedRoles.push(target);
        } else if (
          (desired.includes("software") || desired.includes("full stack") || desired.includes("fullstack")) &&
          (target.includes("engineer") || target.includes("developer"))
        ) {
          bestScore = Math.max(bestScore, 60);
        }
      }
    }
    roleRaw = bestScore;
  }

  const uniqueMatchedRoles = Array.from(new Set(matchedRoles));
  const roleExplanation =
    desiredRoles.length === 0
      ? "No desired roles selected yet."
      : uniqueMatchedRoles.length > 0
      ? `Aligns with your interest in ${uniqueMatchedRoles.slice(0, 3).join(", ")}.`
      : roleRaw >= 60
      ? `General engineering/product alignment with ${startup.name}'s target functions.`
      : `Your desired roles (${candidate.desiredRoles.slice(0, 2).join(", ")}) differ from ${startup.name}'s primary functions.`;

  // 3. Industry preference (15%)
  const preferredIndustries = (candidate.preferredIndustries ?? []).map(normalizeToken);
  const startupIndustry = normalizeToken(startup.industry);
  let industryRaw = 0;
  const matchedIndustries: string[] = [];

  if (preferredIndustries.length === 0) {
    missingDataHints.push("Select preferred industries to score sector alignment.");
  } else {
    if (preferredIndustries.includes(startupIndustry)) {
      industryRaw = 100;
      matchedIndustries.push(startup.industry);
    } else if (
      (preferredIndustries.includes("artificial intelligence") &&
        (startupIndustry === "developer tools" ||
          startupIndustry === "enterprise technology" ||
          startupIndustry.includes("artificial intelligence"))) ||
      (preferredIndustries.includes("saas") &&
        (startupIndustry === "developer tools" || startupIndustry === "enterprise technology" || startupIndustry === "fintech")) ||
      (preferredIndustries.includes("developer tools") && startupIndustry === "saas")
    ) {
      industryRaw = 60;
      matchedIndustries.push(`${startup.industry} (adjacent)`);
    }
  }

  const industryExplanation =
    preferredIndustries.length === 0
      ? "No preferred industries configured yet."
      : industryRaw === 100
      ? `Matches your preferred ${startup.industry} sector.`
      : industryRaw > 0
      ? `${startup.industry} is adjacent to your preferred sectors.`
      : `${startup.industry} is outside your currently selected industries.`;

  // 4. Location preference (10%)
  const preferredLocs = (candidate.preferredLocations ?? []).map(extractCity);
  const candidateCity = candidate.location ? extractCity(candidate.location) : null;
  const startupCity = extractCity(startup.location);
  let locationRaw = 0;
  const matchedLocations: string[] = [];

  if (preferredLocs.length === 0 && !candidateCity && candidate.workMode === "any") {
    missingDataHints.push("Add preferred locations to refine city matching.");
  } else if (preferredLocs.includes(startupCity)) {
    locationRaw = 100;
    matchedLocations.push(startup.location);
  } else if (preferredLocs.includes("remote") || candidate.workMode === "remote") {
    locationRaw = 65;
    matchedLocations.push("Remote-open preference");
  } else if (candidateCity && candidateCity === startupCity) {
    locationRaw = 90;
    matchedLocations.push(startup.location);
  } else if (preferredLocs.some((l) => l.includes("india") || l.includes("anywhere"))) {
    locationRaw = 75;
    matchedLocations.push("Pan-India flexibility");
  } else if (candidate.workMode === "any" && (preferredLocs.length > 0 || candidateCity)) {
    locationRaw = 35;
  }

  const locationExplanation =
    locationRaw >= 90
      ? `Located in ${startup.location}, matching your location preference.`
      : locationRaw >= 65
      ? `Partial location fit (${startup.location}) given your remote/India preferences.`
      : preferredLocs.length === 0 && !candidateCity
      ? "No preferred location or home city set."
      : `Startup is in ${startup.location}, outside your preferred cities.`;

  // 5. Project & experience relevance (15%)
  const projects = candidate.projects ?? [];
  const workItems = [...(candidate.internships ?? []), ...(candidate.experience ?? [])];
  let projectExpRaw = 0;
  const matchedProjectSignals: string[] = [];

  if (projects.length === 0 && workItems.length === 0) {
    missingDataHints.push("Add at least one project or internship to boost experience relevance.");
  } else {
    const candidateNarrative = [
      ...projects.map((p) => `${p.title} ${p.description} ${(p.technologies ?? []).join(" ")}`),
      ...workItems.map((w) => `${w.role} ${w.company} ${w.description ?? ""}`),
    ]
      .join(" ")
      .toLowerCase();

    const startupSignals = Array.from(
      new Set([
        ...startupTech,
        ...Array.from(tokenizeKeywords(`${startup.industry} ${startup.description}`)).filter(
          (w) => w.length >= 4
        ),
      ])
    );

    for (const tech of startupTech) {
      if (candidateNarrative.includes(tech)) {
        matchedProjectSignals.push(tech);
      }
    }

    const domainHits = startupSignals.filter(
      (sig) => sig.length >= 5 && candidateNarrative.includes(sig)
    );
    const totalSignals = matchedProjectSignals.length * 2 + Math.min(domainHits.length, 4);

    // Give baseline credit for having substantive projects/experience, scaled by relevance
    const hasDepth = projects.length + workItems.length >= 2 ? 20 : 10;
    projectExpRaw = Math.min(100, hasDepth + totalSignals * 16);
  }

  const projectExplanation =
    projects.length === 0 && workItems.length === 0
      ? "No projects or internships added yet."
      : matchedProjectSignals.length > 0
      ? `Your projects/experience demonstrate applied work with ${Array.from(new Set(matchedProjectSignals)).slice(0, 3).join(", ")}.`
      : `You have ${projects.length} project(s) and ${workItems.length} work/internship item(s), though with limited direct domain keyword overlap.`;

  const breakdown: MatchFactorBreakdown[] = [
    {
      key: "skillOverlap",
      label: "Skill Overlap",
      weightPercent: Math.round(weights.skillOverlap * 100),
      rawScore: skillRaw,
      weightedPoints: Number((skillRaw * weights.skillOverlap).toFixed(1)),
      matchedItems: matchedSkills,
      explanation: skillExplanation,
    },
    {
      key: "roleAlignment",
      label: "Role Alignment",
      weightPercent: Math.round(weights.roleAlignment * 100),
      rawScore: roleRaw,
      weightedPoints: Number((roleRaw * weights.roleAlignment).toFixed(1)),
      matchedItems: uniqueMatchedRoles,
      explanation: roleExplanation,
    },
    {
      key: "industryPreference",
      label: "Industry Fit",
      weightPercent: Math.round(weights.industryPreference * 100),
      rawScore: industryRaw,
      weightedPoints: Number((industryRaw * weights.industryPreference).toFixed(1)),
      matchedItems: matchedIndustries,
      explanation: industryExplanation,
    },
    {
      key: "locationPreference",
      label: "Location Fit",
      weightPercent: Math.round(weights.locationPreference * 100),
      rawScore: locationRaw,
      weightedPoints: Number((locationRaw * weights.locationPreference).toFixed(1)),
      matchedItems: matchedLocations,
      explanation: locationExplanation,
    },
    {
      key: "projectExperienceRelevance",
      label: "Projects & Experience",
      weightPercent: Math.round(weights.projectExperienceRelevance * 100),
      rawScore: projectExpRaw,
      weightedPoints: Number((projectExpRaw * weights.projectExperienceRelevance).toFixed(1)),
      matchedItems: Array.from(new Set(matchedProjectSignals)),
      explanation: projectExplanation,
    },
  ];

  const totalScore = Math.min(
    100,
    Math.round(breakdown.reduce((sum, item) => sum + item.weightedPoints, 0))
  );
  const category = getMatchCategory(totalScore);

  const productFocus = extractProductFocus(startup.description);
  const matchedProjectTitles = projects
    .filter((p) => {
      const text = `${p.title} ${(p.technologies ?? []).join(" ")}`.toLowerCase();
      return matchedProjectSignals.some((sig) => text.includes(sig.toLowerCase()));
    })
    .map((p) => p.title.split(" - ")[0]?.trim() || p.title)
    .slice(0, 1);

  // Build concise, company-specific summary reason grounded in actual signals
  const highlights: string[] = [];
  if (matchedSkills.length > 0) {
    highlights.push(`${matchedSkills.slice(0, 3).join(", ")}`);
  }
  if (uniqueMatchedRoles.length > 0) {
    highlights.push(`${uniqueMatchedRoles[0]} alignment`);
  }
  if (locationRaw >= 90) {
    highlights.push(`${startup.location} base`);
  }

  let summaryReason: string;
  if (highlights.length > 0) {
    const projectClause =
      matchedProjectTitles.length > 0
        ? `, backed by your ${matchedProjectTitles[0]} project`
        : "";
    summaryReason = `Matches on ${highlights.join(" and ")} for ${startup.name}'s work in ${productFocus}${projectClause}.`;
  } else if (totalScore > 0) {
    summaryReason = `Partial overlap with ${startup.name}'s focus on ${productFocus}; adding matching stack or role signals will clarify fit.`;
  } else {
    summaryReason = `Add skills, desired roles, and sector preferences to evaluate fit for ${startup.name}'s ${productFocus}.`;
  }

  return {
    startupId: String(startup._id),
    slug: startup.slug,
    totalScore,
    category,
    breakdown,
    summaryReason,
    missingDataHints,
  };
}

