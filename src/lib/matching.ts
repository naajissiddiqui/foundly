import type { ICandidateProfile } from "@/models/CandidateProfile";
import type { IStartup } from "@/models/Startup";

export interface MatchWeights {
  skillOverlap: number;
  projectExperienceRelevance: number;
  roleAlignment: number;
  industryPreference: number;
  educationProfileFit: number;
}

export const DEFAULT_MATCH_WEIGHTS: MatchWeights = {
  skillOverlap: 0.3,
  projectExperienceRelevance: 0.25,
  roleAlignment: 0.2,
  industryPreference: 0.15,
  educationProfileFit: 0.1,
};

export interface MatchFactorBreakdown {
  key: keyof MatchWeights;
  label: string;
  weightPercent: number;
  rawScore: number; // 0-100
  weightedPoints: number;
  matchedItems: string[];
  evaluated: boolean;
  explanation: string;
}

export type MatchCategory =
  | "Strong match"
  | "Good match"
  | "Partial match"
  | "Low match";

export function getMatchCategory(score: number): MatchCategory {
  if (score >= 70) return "Strong match";
  if (score >= 50) return "Good match";
  if (score >= 30) return "Partial match";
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
  next: "next.js",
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
  springboot: "spring boot",
  huggingface: "hugging face",
  distilbert: "transformers",
};

const RELATED_SKILL_CLUSTERS: string[][] = [
  ["react", "next.js", "typescript", "javascript", "tailwind css"],
  ["node.js", "express", "typescript", "rest apis", "graphql", "postgresql", "mongodb"],
  ["python", "pytorch", "tensorflow", "machine learning", "nlp", "llms", "transformers", "fastapi"],
  ["go", "java", "spring boot", "microservices", "kafka", "postgresql", "mysql", "redis"],
  ["aws", "docker", "kubernetes", "terraform", "linux", "mlops"],
  ["react native", "flutter", "android", "ios"],
  ["sql", "postgresql", "mysql", "clickhouse", "mongodb"],
];

const GENERIC_DOMAIN_STOPWORDS = new Set([
  "india",
  "indian",
  "company",
  "companies",
  "startup",
  "startups",
  "platform",
  "platforms",
  "product",
  "products",
  "service",
  "services",
  "system",
  "systems",
  "solution",
  "solutions",
  "application",
  "applications",
  "enterprise",
  "digital",
  "modern",
  "based",
  "built",
  "build",
  "building",
  "using",
  "focused",
  "focus",
  "across",
  "teams",
  "team",
  "users",
  "user",
  "businesses",
  "business",
  "software",
  "tools",
  "tool",
  "technology",
  "technologies",
  "helping",
  "enabling",
  "powered",
  "providing",
  "delivers",
  "delivering",
  "data",
  "full-stack",
  "high",
  "scale",
  "leading",
  "manage",
  "management",
  "fast",
  "real-time",
]);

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
  if (
    lower.includes("gurugram") ||
    lower.includes("gurgaon") ||
    lower.includes("ncr") ||
    lower.includes("delhi") ||
    lower.includes("noida")
  ) {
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

  const words = trimmedClause.split(/\s+/).slice(0, 7);
  while (
    words.length > 3 &&
    /^(and|or|of|for|at|in|on|with|to|offering|providing|enabling|combining|delivering|connecting|powering|helping|built|global|daily|a|an|b)$/i.test(
      words[words.length - 1].replace(/,+$/, "")
    )
  ) {
    words.pop();
  }

  let phrase = words.join(" ").replace(/[,:;-]+$/g, "").trim();
  if (
    /^[A-Z][a-z]+/.test(phrase) &&
    !/^(AI|UPI|SaaS|API|GPU|GraphQL|Indian|India)\b/.test(phrase)
  ) {
    phrase = phrase.charAt(0).toLowerCase() + phrase.slice(1);
  }
  return phrase || "its core engineering platform";
}

function expandDomainAliases(text: string): string[] {
  const lower = text.toLowerCase();
  const terms: string[] = [];
  if (/\b(payment|checkout|payout|upi|billing|invoicing|subscription|revops)\b/.test(lower)) {
    terms.push("payment", "webhook", "transaction", "billing");
  }
  if (/\b(llm|generative|ai agent|voice|speech|indic|nlp|multilingual)\b/.test(lower)) {
    terms.push("llm", "prompt", "nlp", "transformer", "pytorch", "inference");
  }
  if (/\b(gpu|cloud|kubernetes|mlops|observability|telemetry|monitoring|tracing)\b/.test(lower)) {
    terms.push("docker", "linux", "aws", "latency", "api", "pipeline");
  }
  if (/\b(low-code|internal tool|workflow|developer platform|api|graphql|database)\b/.test(lower)) {
    terms.push("react", "typescript", "node.js", "rest", "api", "database");
  }
  if (/\b(healthcare|medical|radiology|x-ray|clinical|diagnostic|wellness)\b/.test(lower)) {
    terms.push("clinical", "ocr", "model", "classification", "accuracy");
  }
  return terms;
}

export function calculateStartupMatch(
  candidate: CandidateMatchInput,
  startup: StartupMatchInput,
  weights: MatchWeights = DEFAULT_MATCH_WEIGHTS
): StartupMatchResult {
  const missingDataHints: string[] = [];

  // 1. Technical Skills Alignment (30%)
  const candidateSkills = Array.from(new Set((candidate.skills ?? []).map(normalizeSkill)));
  const startupTech = Array.from(new Set((startup.technologies ?? []).map(normalizeSkill)));
  let skillRaw = 0;
  let skillEvaluated = false;
  const matchedSkills: string[] = [];
  const relatedSkills: string[] = [];
  const missingTech: string[] = [];

  if (candidateSkills.length === 0) {
    missingDataHints.push("Add technical skills to evaluate stack alignment.");
  } else if (startupTech.length === 0) {
    missingDataHints.push(`${startup.name} has no recorded technology stack to compare against.`);
  } else {
    skillEvaluated = true;
    let earnedUnits = 0;
    let relatedUnits = 0;
    for (const tech of startupTech) {
      if (candidateSkills.includes(tech)) {
        earnedUnits += 1;
        matchedSkills.push(tech);
      } else if (candidateSkills.some((cs) => areSkillsRelated(cs, tech))) {
        relatedUnits += 0.35;
        relatedSkills.push(tech);
      } else {
        missingTech.push(tech);
      }
    }
    // Cap purely indirect related-tech credit at 35% of stack size so direct matches drive high scores
    const cappedRelated = Math.min(relatedUnits, startupTech.length * 0.35);
    const denominator = Math.max(startupTech.length, 3);
    skillRaw = Math.min(100, Math.round(((earnedUnits + cappedRelated) / denominator) * 100));
  }

  const skillExplanation =
    candidateSkills.length === 0
      ? "Cannot score technical alignment because no skills are listed on your profile."
      : startupTech.length === 0
      ? `${startup.name} does not list specific technologies yet, so no skill points were awarded.`
      : matchedSkills.length > 0
      ? `Matches ${matchedSkills.length}/${startupTech.length} listed technologies (${matchedSkills.slice(0, 4).join(", ")})${
          missingTech.length > 0 ? `; missing ${missingTech.slice(0, 3).join(", ")}` : ""
        }.`
      : relatedSkills.length > 0
      ? `No direct stack overlap with ${startup.name} (${startupTech.slice(0, 4).join(", ")}); only adjacent familiarity via ${relatedSkills.slice(0, 2).join(", ")}.`
      : `Your listed skills do not overlap with ${startup.name}'s stack (${startupTech.slice(0, 4).join(", ")}).`;

  // 2. Project & Experience Relevance (25%)
  const projects = candidate.projects ?? [];
  const workItems = [...(candidate.internships ?? []), ...(candidate.experience ?? [])];
  let projectExpRaw = 0;
  let projectEvaluated = false;
  const matchedProjectSignals: string[] = [];
  const supportingWorkTitles: string[] = [];

  if (projects.length === 0 && workItems.length === 0) {
    missingDataHints.push("Add projects or internships to score applied engineering relevance.");
  } else {
    projectEvaluated = true;
    const startupKeywords = Array.from(
      tokenizeKeywords(`${startup.industry} ${startup.description}`)
    ).filter((w) => w.length >= 4 && !GENERIC_DOMAIN_STOPWORDS.has(w));
    const startupDomainTerms = Array.from(
      new Set([...startupKeywords, ...expandDomainAliases(startup.description)])
    );

    const candidateEntries: Array<{ label: string; text: string; techs: string[] }> = [
      ...workItems.map((w) => ({
        label: `${w.role} at ${w.company}`,
        text: `${w.role} ${w.company} ${w.description ?? ""}`.toLowerCase(),
        techs: [],
      })),
      ...projects.map((p) => ({
        label: p.title.split(/\s+[-–—]\s+/)[0]?.trim() || p.title,
        text: `${p.title} ${p.description} ${(p.technologies ?? []).join(" ")}`.toLowerCase(),
        techs: (p.technologies ?? []).map(normalizeSkill),
      })),
    ];

    const entryScores: Array<{ label: string; score: number }> = [];

    for (const entry of candidateEntries) {
      let techHits = 0;
      for (const tech of startupTech) {
        if (entry.techs.includes(tech) || entry.text.includes(tech)) {
          techHits += 1;
          matchedProjectSignals.push(tech);
        }
      }

      let domainHits = 0;
      for (const kw of startupDomainTerms) {
        if (entry.text.includes(kw)) {
          domainHits += 1;
        }
      }

      // Require real technology or domain overlap — never give baseline points for unrelated entries
      const entryScore =
        techHits === 0 && domainHits === 0
          ? 0
          : Math.min(100, techHits * 20 + Math.min(domainHits, 4) * 12);

      if (entryScore > 0) {
        entryScores.push({ label: entry.label, score: entryScore });
      }
    }

    entryScores.sort((a, b) => b.score - a.score);
    if (entryScores.length > 0) {
      const top1 = entryScores[0].score;
      const top2 = entryScores[1]?.score ?? 0;
      projectExpRaw = Math.min(
        100,
        Math.round(entryScores.length >= 2 ? top1 * 0.7 + top2 * 0.3 : top1 * 0.85)
      );
      supportingWorkTitles.push(...entryScores.slice(0, 2).map((e) => e.label));
    }
  }

  const uniqueProjectSignals = Array.from(new Set(matchedProjectSignals));
  const projectExplanation =
    projects.length === 0 && workItems.length === 0
      ? "No projects or internships provided yet, so no experience points were awarded."
      : supportingWorkTitles.length > 0
      ? `Supported by ${supportingWorkTitles.join(" and ")}${
          uniqueProjectSignals.length > 0
            ? ` using ${uniqueProjectSignals.slice(0, 3).join(", ")}`
            : ""
        }.`
      : `Your recorded projects and internships have minimal overlap with ${startup.name}'s ${startup.industry.toLowerCase()} focus and stack.`;

  // 3. Role / Engineering Opportunity Relevance (20%)
  const desiredRoles = (candidate.desiredRoles ?? []).map(normalizeToken);
  const targetRoles = (startup.targetRoles ?? []).map(normalizeToken);
  let roleRaw = 0;
  let roleEvaluated = false;
  const matchedRoles: string[] = [];

  if (desiredRoles.length === 0) {
    missingDataHints.push("Select desired roles to measure opportunity relevance.");
  } else if (targetRoles.length === 0) {
    missingDataHints.push(`${startup.name} does not list open/target role functions yet.`);
  } else {
    roleEvaluated = true;
    let baseRoleFit = 0;
    for (const desired of desiredRoles) {
      const desiredWords = Array.from(tokenizeKeywords(desired)).filter(
        (w) => !["engineer", "developer", "intern", "associate", "lead"].includes(w)
      );
      for (const target of targetRoles) {
        if (desired === target) {
          baseRoleFit = 100;
          matchedRoles.push(target);
        } else if (desired.includes(target) || target.includes(desired)) {
          baseRoleFit = Math.max(baseRoleFit, 90);
          matchedRoles.push(target);
        } else if (desiredWords.length > 0 && desiredWords.some((w) => target.includes(w))) {
          baseRoleFit = Math.max(baseRoleFit, 75);
          matchedRoles.push(target);
        } else if (
          (desired.includes("software") ||
            desired.includes("full stack") ||
            desired.includes("fullstack")) &&
          (target.includes("engineer") || target.includes("developer"))
        ) {
          baseRoleFit = Math.max(baseRoleFit, 55);
        }
      }
    }

    // Weight role relevance by actual technical and project readiness for this startup
    const readinessFactor = Math.min(
      1,
      0.25 + 0.5 * (skillRaw / 100) + 0.25 * (projectExpRaw / 100)
    );
    roleRaw = baseRoleFit === 0 ? 0 : Math.round(baseRoleFit * readinessFactor);
  }

  const uniqueMatchedRoles = Array.from(new Set(matchedRoles));
  const roleExplanation =
    desiredRoles.length === 0
      ? "No desired roles selected yet."
      : targetRoles.length === 0
      ? `No target roles recorded for ${startup.name}.`
      : uniqueMatchedRoles.length > 0
      ? `Matches target function (${uniqueMatchedRoles.slice(0, 2).join(", ")}) calibrated to your ${skillRaw}% stack readiness for ${startup.name}.`
      : roleRaw > 0
      ? `Broad engineering overlap with ${startup.name}'s roles, tempered by ${skillRaw}% stack alignment.`
      : `Desired roles (${candidate.desiredRoles.slice(0, 2).join(", ")}) differ from ${startup.name}'s focus (${startup.targetRoles.slice(0, 2).join(", ")}).`;

  // 4. Industry & Domain Interest (15%)
  const preferredIndustries = (candidate.preferredIndustries ?? []).map(normalizeToken);
  const startupIndustry = normalizeToken(startup.industry);
  let industryRaw = 0;
  let industryEvaluated = false;
  const matchedIndustries: string[] = [];

  if (preferredIndustries.length === 0) {
    missingDataHints.push("Select preferred industries to score sector interest.");
  } else {
    industryEvaluated = true;
    if (preferredIndustries.includes(startupIndustry)) {
      industryRaw = 100;
      matchedIndustries.push(startup.industry);
    } else if (
      (preferredIndustries.includes("artificial intelligence") &&
        (startupIndustry === "developer tools" ||
          startupIndustry === "enterprise technology" ||
          startupIndustry.includes("artificial intelligence"))) ||
      (preferredIndustries.includes("saas") &&
        (startupIndustry === "developer tools" ||
          startupIndustry === "enterprise technology" ||
          startupIndustry === "fintech")) ||
      (preferredIndustries.includes("developer tools") && startupIndustry === "saas")
    ) {
      industryRaw = 45;
      matchedIndustries.push(`${startup.industry} (adjacent)`);
    }
  }

  const industryExplanation =
    preferredIndustries.length === 0
      ? "No preferred industries configured yet, so 0 points awarded."
      : industryRaw === 100
      ? `${startup.industry} directly matches your selected industry interests.`
      : industryRaw > 0
      ? `${startup.industry} is adjacent to your preferred industries (${candidate.preferredIndustries.slice(0, 2).join(", ")}).`
      : `${startup.industry} is outside your selected industry preferences (${candidate.preferredIndustries.slice(0, 2).join(", ")}).`;

  // 5. Education & Other Profile Relevance (10%)
  const educationList = candidate.education ?? [];
  const preferredLocs = (candidate.preferredLocations ?? []).map(extractCity);
  const candidateCity = candidate.location ? extractCity(candidate.location) : null;
  const startupCity = extractCity(startup.location);
  let eduFitRaw = 0;
  let eduFitEvaluated = false;
  const matchedProfileSignals: string[] = [];

  if (educationList.length === 0 && preferredLocs.length === 0 && !candidateCity) {
    missingDataHints.push("Add education and city preferences to evaluate profile and location fit.");
  } else {
    eduFitEvaluated = true;
    let eduPoints = 0;
    if (educationList.length > 0) {
      const eduText = educationList
        .map((e) => `${e.degree} ${e.fieldOfStudy ?? ""} ${e.college}`)
        .join(" ")
        .toLowerCase();
      const hasTechDegree =
        /\b(computer|software|information technology|it\b|cs\b|cse\b|b\.?e\.?|b\.?tech|m\.?tech|bca|mca|data science|ai|engineering)\b/i.test(
          eduText
        );
      eduPoints += hasTechDegree ? 40 : 20;
      const currentYear = new Date().getFullYear();
      const activeOrRecent = educationList.some(
        (e) =>
          e.status === "currently_studying" ||
          (e.graduationYear != null && e.graduationYear >= currentYear - 1)
      );
      if (activeOrRecent) {
        eduPoints += 20;
      }
      matchedProfileSignals.push(
        educationList[0].fieldOfStudy
          ? `${educationList[0].degree} (${educationList[0].fieldOfStudy})`
          : educationList[0].degree
      );
    }

    let locPoints = 0;
    if (preferredLocs.includes(startupCity)) {
      locPoints = 40;
      matchedProfileSignals.push(startup.location);
    } else if (candidateCity && candidateCity === startupCity) {
      locPoints = 35;
      matchedProfileSignals.push(startup.location);
    } else if (preferredLocs.includes("remote") || candidate.workMode === "remote") {
      locPoints = 18;
      matchedProfileSignals.push("Remote flexibility");
    } else if (preferredLocs.some((l) => l.includes("india") || l.includes("anywhere"))) {
      locPoints = 25;
      matchedProfileSignals.push("Pan-India flexibility");
    }

    eduFitRaw = Math.min(100, eduPoints + locPoints);
  }

  const eduFitExplanation = !eduFitEvaluated
    ? "Education and city preferences are empty, so 0 points awarded."
    : matchedProfileSignals.length > 0
    ? `Profile signals matched: ${matchedProfileSignals.join(" · ")}${
        !preferredLocs.includes(startupCity) && candidateCity !== startupCity
          ? ` (${startup.location} is outside your preferred cities)`
          : ""
      }.`
    : `Startup location (${startup.location}) does not match your preferred cities.`;

  const breakdown: MatchFactorBreakdown[] = [
    {
      key: "skillOverlap",
      label: "Technical Skills Alignment",
      weightPercent: Math.round(weights.skillOverlap * 100),
      rawScore: skillRaw,
      weightedPoints: Number((skillRaw * weights.skillOverlap).toFixed(1)),
      matchedItems: matchedSkills,
      evaluated: skillEvaluated,
      explanation: skillExplanation,
    },
    {
      key: "projectExperienceRelevance",
      label: "Projects & Experience",
      weightPercent: Math.round(weights.projectExperienceRelevance * 100),
      rawScore: projectExpRaw,
      weightedPoints: Number((projectExpRaw * weights.projectExperienceRelevance).toFixed(1)),
      matchedItems: Array.from(new Set([...supportingWorkTitles, ...uniqueProjectSignals])),
      evaluated: projectEvaluated,
      explanation: projectExplanation,
    },
    {
      key: "roleAlignment",
      label: "Role Relevance",
      weightPercent: Math.round(weights.roleAlignment * 100),
      rawScore: roleRaw,
      weightedPoints: Number((roleRaw * weights.roleAlignment).toFixed(1)),
      matchedItems: uniqueMatchedRoles,
      evaluated: roleEvaluated,
      explanation: roleExplanation,
    },
    {
      key: "industryPreference",
      label: "Industry & Domain",
      weightPercent: Math.round(weights.industryPreference * 100),
      rawScore: industryRaw,
      weightedPoints: Number((industryRaw * weights.industryPreference).toFixed(1)),
      matchedItems: matchedIndustries,
      evaluated: industryEvaluated,
      explanation: industryExplanation,
    },
    {
      key: "educationProfileFit",
      label: "Education & Location Fit",
      weightPercent: Math.round(weights.educationProfileFit * 100),
      rawScore: eduFitRaw,
      weightedPoints: Number((eduFitRaw * weights.educationProfileFit).toFixed(1)),
      matchedItems: matchedProfileSignals,
      evaluated: eduFitEvaluated,
      explanation: eduFitExplanation,
    },
  ];

  const totalScore = Math.min(
    100,
    Math.round(breakdown.reduce((sum, item) => sum + item.weightedPoints, 0))
  );
  const category = getMatchCategory(totalScore);

  // Build specific, non-generic explanation covering skills, projects/experience, product domain, and gaps
  const productFocus = extractProductFocus(startup.description);
  const summaryParts: string[] = [];

  if (matchedSkills.length > 0) {
    summaryParts.push(
      `Matches on ${matchedSkills.slice(0, 4).join(", ")} for ${startup.name}'s work on ${productFocus}`
    );
  } else {
    summaryParts.push(
      `Limited direct stack overlap with ${startup.name}'s focus on ${productFocus}`
    );
  }

  if (supportingWorkTitles.length > 0) {
    summaryParts.push(`backed by ${supportingWorkTitles.slice(0, 2).join(" and ")}`);
  } else if (projects.length > 0 || workItems.length > 0) {
    summaryParts.push(
      `though your recorded projects do not directly cover ${startup.industry.toLowerCase()} workflows`
    );
  }

  const gapParts: string[] = [];
  if (missingTech.length > 0) {
    gapParts.push(`missing ${missingTech.slice(0, 2).join(", ")}`);
  }
  if (industryEvaluated && industryRaw === 0) {
    gapParts.push(`${startup.industry} is outside preferred sectors`);
  }
  if (missingDataHints.length > 0 && totalScore < 40) {
    gapParts.push(missingDataHints[0].replace(/\.$/, "").toLowerCase());
  }

  const gapClause = gapParts.length > 0 ? ` (${gapParts.join("; ")})` : "";
  const summaryReason = `${summaryParts.join(", ")}${gapClause}.`;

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
