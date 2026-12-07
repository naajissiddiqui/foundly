import { z } from "zod";
import { getEnv, getGroqModel } from "./env";
import { sanitizeText } from "./sanitize";
import type { EmailGenerationMethod, EmailStyle } from "@/models/EmailDraft";
import type { ICandidateProfile } from "@/models/CandidateProfile";
import type { IStartup } from "@/models/Startup";
import type { IFounder } from "@/models/Founder";
import type { StartupMatchResult } from "./matching";

export interface EmailGenerationInput {
  candidate: Pick<
    ICandidateProfile,
    | "fullName"
    | "location"
    | "headline"
    | "education"
    | "skills"
    | "internships"
    | "experience"
    | "projects"
    | "achievements"
    | "linkedinUrl"
    | "portfolioUrl"
  > & {
    bio?: string | null;
    desiredRoles?: string[];
  };
  startup: Pick<
    IStartup,
    | "name"
    | "industry"
    | "location"
    | "description"
    | "fundingStage"
    | "technologies"
    | "verifiedFacts"
    | "website"
  > & {
    targetRoles?: string[];
  };
  founder: Pick<IFounder, "fullName" | "designation" | "professionalSummary" | "education">;
  match: Pick<StartupMatchResult, "totalScore" | "summaryReason" | "breakdown">;
  desiredRole: string;
  style: EmailStyle;
}

export interface EmailGenerationOutput {
  subject: string;
  body: string;
  personalisationAngle: string;
  personalisationReason: string;
  candidateFactsUsed: string[];
  companyFactsUsed: string[];
  wordCount: number;
  generationMethod: EmailGenerationMethod;
  modelUsed: string | null;
  fallbackReason?: string;
}

export interface EmailGenerationProvider {
  generate(input: EmailGenerationInput): Promise<EmailGenerationOutput>;
}

export interface EmailValidationResult {
  valid: boolean;
  wordCount: number;
  paragraphCount: number;
  issues: string[];
}

const groqOutputSchema = z.object({
  subject: z.string().min(6).max(180),
  body: z.string().min(100).max(4000),
  personalisationAngle: z.string().min(8).max(320),
  personalisationReason: z.string().min(20).max(900),
  candidateFactsUsed: z.array(z.string().trim().min(3).max(300)).min(1).max(8).optional(),
  companyFactsUsed: z.array(z.string().trim().min(3).max(300)).min(1).max(8).optional(),
});

const SKILL_DISPLAY_MAP: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  react: "React",
  "next.js": "Next.js",
  "node.js": "Node.js",
  express: "Express",
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  mongodb: "MongoDB",
  "tailwind css": "Tailwind CSS",
  kubernetes: "Kubernetes",
  "machine learning": "Machine Learning",
  llms: "LLMs",
  nlp: "NLP",
  "computer vision": "Computer Vision",
  go: "Go",
  "rest apis": "REST APIs",
  graphql: "GraphQL",
  aws: "AWS",
  "google cloud": "Google Cloud",
  docker: "Docker",
  pytorch: "PyTorch",
  tensorflow: "TensorFlow",
  "react native": "React Native",
  flutter: "Flutter",
  "ruby on rails": "Ruby on Rails",
  python: "Python",
  java: "Java",
  "spring boot": "Spring Boot",
  clickhouse: "ClickHouse",
  kafka: "Kafka",
  redis: "Redis",
  fastapi: "FastAPI",
  opentelemetry: "OpenTelemetry",
  microservices: "Microservices",
  "ai agents": "AI Agents",
  solidity: "Solidity",
  sql: "SQL",
};

const BANNED_PHRASES: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bdeeply inspired\b/i, reason: "Contains banned cliché ('deeply inspired')" },
  { pattern: /\bpassionate about leveraging\b/i, reason: "Contains banned cliché ('passionate about leveraging')" },
  { pattern: /\brevolutionary platform\b/i, reason: "Contains banned cliché ('revolutionary platform')" },
  { pattern: /\bthoroughly impressed\b/i, reason: "Contains banned cliché ('thoroughly impressed')" },
  { pattern: /\bincredible work\b/i, reason: "Contains banned cliché ('incredible work')" },
  { pattern: /\bpick your brain\b/i, reason: "Contains banned cliché ('pick your brain')" },
  { pattern: /\baligns perfectly with your vision\b/i, reason: "Contains banned cliché ('aligns perfectly with your vision')" },
  { pattern: /\bgame[- ]changer\b/i, reason: "Contains marketing hype ('game-changer')" },
  { pattern: /\b10[- ]minute\b/i, reason: "Contains forced 10-minute meeting ask" },
  { pattern: /\bhope (this email finds you well|you are doing well|you're doing well)\b/i, reason: "Contains generic greeting filler" },
  { pattern: /\baligns with your tech stack\b/i, reason: "Contains generic AI template phrasing" },
  { pattern: /\bsharpened my skills\b/i, reason: "Contains generic resume phrasing" },
  {
    pattern: /\b(our agency|our services|we help companies|service offering|freelance services|consulting services|book a demo|discovery call|our clients|retainer|outsource)\b/i,
    reason: "Sounds like a B2B sales or agency pitch rather than a candidate application",
  },
];

const INDUSTRY_DOMAIN_KEYWORDS: Record<string, string[]> = {
  fintech: ["payment", "payments", "checkout", "webhook", "api", "rest", "latency", "idempotent", "ledger", "postgresql", "mysql", "java", "go", "kafka", "security"],
  saas: ["billing", "subscription", "payment", "webhook", "api", "rest", "latency", "mysql", "postgresql", "java", "typescript", "react", "microservices", "aws", "ses"],
  "developer tools": ["typescript", "react", "next.js", "java", "spring boot", "mongodb", "docker", "api", "rest", "workflow", "dashboard", "microservices", "developer", "open-source"],
  "artificial intelligence": ["python", "pytorch", "nlp", "llm", "llms", "agent", "prompt", "transformer", "transformers", "distilbert", "whisper", "hugging face", "inference", "fastapi", "ocr", "pipeline", "model", "mlops", "docker", "linux", "go", "api", "latency"],
  healthtech: ["python", "nlp", "ml", "ocr", "model", "accuracy", "api", "react native", "fastapi", "backend", "pipeline"],
};

export function countEmailWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function extractEmailBodyParagraphs(body: string): string[] {
  const blocks = body
    .trim()
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.filter((block, index) => {
    if (index === 0 && /^(hi|hello|dear)\b/i.test(block) && block.length < 60) {
      return false;
    }
    if (
      index >= blocks.length - 1 &&
      /^(best|warm|thanks|thank you|sincerely|regards)\b/i.test(block) &&
      block.length < 90
    ) {
      return false;
    }
    if (
      blocks.length >= 3 &&
      index === blocks.length - 1 &&
      block.split(/\s+/).length <= 4 &&
      !/[.!?]$/.test(block)
    ) {
      return false;
    }
    return true;
  });
}

function formatSkillsForProse(rawSkills: string[], candidateSkills: string[]): string[] {
  const seen = new Set<string>();
  const formatted: string[] = [];
  for (const s of rawSkills) {
    const lower = s.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    if (SKILL_DISPLAY_MAP[lower]) {
      formatted.push(SKILL_DISPLAY_MAP[lower]);
      continue;
    }
    const original = candidateSkills.find((cs) => cs.toLowerCase() === lower);
    if (original) {
      formatted.push(original);
      continue;
    }
    formatted.push(s.charAt(0).toUpperCase() + s.slice(1));
  }
  return formatted;
}

function getFirstName(fullName: string): string {
  const cleaned = fullName.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, "").trim();
  return cleaned.split(/\s+/)[0] || fullName;
}

function splitCleanBullets(description: string | null | undefined): string[] {
  if (!description) return [];
  const trimmed = description.trim();
  if (!trimmed) return [];

  // Normalize wrapped lines inside bullet items before splitting on bullet markers
  if (/(?:^|\r?\n)\s*[•◦▪\-*]\s+/.test(trimmed)) {
    return trimmed
      .split(/(?:\r?\n|^)\s*[•◦▪\-*]\s+/)
      .map((item) => item.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim())
      .filter((item) => item.length >= 12);
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•◦▪\-*\s]+/, "").trim())
    .filter((line) => line.length >= 12);
}

function scoreRelevanceToStartup(text: string, startup: EmailGenerationInput["startup"]): number {
  const lower = text.toLowerCase();
  const startupTokens = new Set(
    `${startup.name} ${startup.industry} ${startup.description} ${startup.technologies.join(" ")} ${startup.verifiedFacts.join(" ")}`
      .toLowerCase()
      .split(/[^a-z0-9.+#]+/)
      .filter((w) => w.length >= 2)
  );
  const words = lower.split(/[^a-z0-9.+#]+/);
  let score = words.reduce((acc, w) => (startupTokens.has(w) ? acc + 2 : acc), 0);

  const industryKeys = INDUSTRY_DOMAIN_KEYWORDS[startup.industry.toLowerCase()] ?? [];
  for (const kw of industryKeys) {
    if (lower.includes(kw)) {
      score += 2;
    }
  }

  for (const tech of startup.technologies) {
    if (lower.includes(tech.toLowerCase())) {
      score += 3;
    }
  }

  // Emphasize payment, webhook, and billing reliability on SaaS billing & Fintech startups
  if (/\b(billing|subscription|payment|checkout|fintech|revenue)\b/i.test(startup.description)) {
    if (/\b(payment|webhook|idempotent|signature|transaction|checkout)\b/i.test(lower)) {
      score += 6;
    }
  }

  // Emphasize GPU/infra alignment if startup mentions GPU / cloud / Kubernetes / MLOps
  if (/\b(gpu|cloud|kubernetes|mlops|observability|infrastructure)\b/i.test(startup.description)) {
    if (/\b(docker|linux|aws|api|latency|pipeline|asynchronous|microservices|python|go|backend)\b/i.test(lower)) {
      score += 2;
    }
  }

  return score;
}

function rankRelevantSkills(input: EmailGenerationInput): string[] {
  const matchedRaw =
    input.match.breakdown.find((b) => b.key === "skillOverlap")?.matchedItems ?? [];
  const startupText = `${input.startup.description} ${input.startup.technologies.join(" ")} ${input.startup.industry}`.toLowerCase();
  const scoredCandidateSkills = [...input.candidate.skills].sort((a, b) => {
    const aMatched = matchedRaw.some((m) => m.toLowerCase() === a.toLowerCase()) ? 10 : 0;
    const bMatched = matchedRaw.some((m) => m.toLowerCase() === b.toLowerCase()) ? 10 : 0;
    const aDomain =
      scoreRelevanceToStartup(a, input.startup) + (startupText.includes(a.toLowerCase()) ? 5 : 0);
    const bDomain =
      scoreRelevanceToStartup(b, input.startup) + (startupText.includes(b.toLowerCase()) ? 5 : 0);
    return bMatched + bDomain - (aMatched + aDomain);
  });

  const merged = [...matchedRaw, ...scoredCandidateSkills];
  return formatSkillsForProse(merged, input.candidate.skills).slice(0, 5);
}

function lowercaseFirstWordIfSafe(phrase: string): string {
  if (
    /^[A-Z][a-z]+/.test(phrase) &&
    !/^(AI|GPU|SaaS|API|APIs|UI|UX|ML|LLM|LLMs|SQL|REST|HTTP|Go|React|Python|Java|Linux|Docker|AWS|India|Indian|Indic)\b/.test(
      phrase
    )
  ) {
    return phrase.charAt(0).toLowerCase() + phrase.slice(1);
  }
  return phrase;
}

function buildStartupFocusClause(startup: EmailGenerationInput["startup"]): string {
  const nonTriviaFact = startup.verifiedFacts.find(
    (f) => !/^(founded|started|launched|incubated|co-founders|founders)\b/i.test(f.trim())
  );

  const rawSource =
    (nonTriviaFact && nonTriviaFact.length >= 25
      ? nonTriviaFact.replace(
          /^(Maintains|Provides|Builds|Develops|Specializes in|Operates|Offers|Uses|Focuses on|Deploys|Automates|Integrates|Powers)\s+/i,
          ""
        )
      : startup.description.split(/\.\s+/)[0]) ?? "";

  let concise = rawSource.replace(/\.$/, "").trim();
  if (concise.length > 95) {
    concise = concise.slice(0, 92).replace(/\s+\S*$/, "");
  }
  concise = lowercaseFirstWordIfSafe(concise);

  if (concise.length >= 16) {
    return concise;
  }
  return `building software in ${startup.industry.toLowerCase()}`;
}

function buildCandidateBackgroundSentence(input: EmailGenerationInput): string {
  const edu = input.candidate.education[0];
  const candidateName = input.candidate.fullName;
  const locationSuffix = input.candidate.location ? ` in ${input.candidate.location}` : "";

  if (edu) {
    const field = edu.fieldOfStudy?.trim();
    const isComputerEng = /computer|software|information|it|cs/i.test(`${edu.degree} ${field ?? ""}`);
    const degreeLabel = field
      ? `${edu.degree} in ${field}`
      : isComputerEng
      ? "Computer Engineering"
      : edu.degree;
    const isStudent = !edu.graduationYear || edu.graduationYear >= new Date().getFullYear();
    if (isStudent) {
      return `I'm ${candidateName}, a ${degreeLabel} undergraduate at ${edu.college}${locationSuffix}`;
    }
    return `I'm ${candidateName}, a ${degreeLabel} graduate from ${edu.college}${locationSuffix}`;
  }

  if (input.candidate.headline) {
    const cleanHeadline = input.candidate.headline.replace(/\.$/, "").trim();
    return `I'm ${candidateName}, a ${cleanHeadline}${locationSuffix}`;
  }

  return `I'm ${candidateName}, a backend-leaning full-stack developer${locationSuffix}`;
}

function cleanBulletToProse(bullet: string): string {
  let clean = bullet.replace(/\.$/, "").trim();
  clean = clean.replace(/^Built end-to-end\s+/i, "built an end-to-end ");
  clean = clean.replace(/^Built\s+/i, "built ");
  clean = clean.replace(/^Engineered\s+/i, "engineered ");
  clean = clean.replace(/^Integrated\s+/i, "integrated ");
  clean = clean.replace(/^Designed\s+/i, "designed ");
  clean = clean.replace(/^Implemented\s+/i, "implemented ");
  clean = clean.replace(/^Developed\s+/i, "developed ");
  clean = clean.replace(/^Reduced\s+/i, "reduced ");
  clean = clean.replace(/^Fine-tuned\s+/i, "fine-tuned ");
  clean = clean.replace(/^Deployed\s+/i, "deployed ");
  clean = clean.replace(/^Evaluated\s+/i, "evaluated ");
  clean = clean.replace(/^Shipped\s+/i, "shipped ");
  clean = clean.replace(/\bhighquality\b/gi, "high-quality");
  return lowercaseFirstWordIfSafe(clean);
}

function buildContextSelection(input: EmailGenerationInput) {
  const relevantSkills = rankRelevantSkills(input);

  const allWork = [...input.candidate.internships, ...input.candidate.experience];
  const rankedWork = [...allWork].sort(
    (a, b) =>
      scoreRelevanceToStartup(`${b.role} ${b.company} ${b.description ?? ""}`, input.startup) -
      scoreRelevanceToStartup(`${a.role} ${a.company} ${a.description ?? ""}`, input.startup)
  );

  const rankedProjects = [...input.candidate.projects].sort(
    (a, b) =>
      scoreRelevanceToStartup(
        `${b.title} ${b.description} ${b.technologies.join(" ")}`,
        input.startup
      ) -
      scoreRelevanceToStartup(
        `${a.title} ${a.description} ${a.technologies.join(" ")}`,
        input.startup
      )
  );

  const companyFacts: string[] = [];
  if (input.startup.description) {
    companyFacts.push(input.startup.description.replace(/\.$/, ""));
  }
  for (const fact of input.startup.verifiedFacts) {
    if (!/^(founded|started|launched|incubated)\s+(in|as|at|by)\b/i.test(fact.trim())) {
      companyFacts.push(fact.replace(/\.$/, ""));
    }
  }
  if (input.startup.technologies.length > 0) {
    companyFacts.push(`Core stack includes ${input.startup.technologies.slice(0, 6).join(", ")}`);
  }
  if (input.founder.professionalSummary) {
    companyFacts.push(
      `${input.founder.fullName} (${input.founder.designation}): ${input.founder.professionalSummary.replace(/\.$/, "")}`
    );
  }

  return {
    founderFirstName: getFirstName(input.founder.fullName),
    candidateName: input.candidate.fullName,
    candidateFirstName: getFirstName(input.candidate.fullName),
    relevantSkills,
    rankedWork,
    rankedProjects,
    companyFacts: companyFacts.slice(0, 5),
    startupFocus: buildStartupFocusClause(input.startup),
  };
}

function extractNumericMetricTokens(text: string): string[] {
  const matches = text.match(/\b\d+(?:[.,]\d+)?\s?(?:%|ms|s\b|x\b|\+)/gi) ?? [];
  return matches.map((m) => m.replace(/[\s,]+/g, "").toLowerCase());
}

function buildSourceCorpus(input: EmailGenerationInput): string {
  const parts = [
    input.candidate.fullName,
    input.candidate.headline ?? "",
    input.candidate.bio ?? "",
    input.candidate.location ?? "",
    input.candidate.skills.join(" "),
    input.candidate.achievements.join(" "),
    ...input.candidate.education.map(
      (e) => `${e.college} ${e.degree} ${e.fieldOfStudy ?? ""} ${e.graduationYear ?? ""}`
    ),
    ...input.candidate.internships.map((w) => `${w.company} ${w.role} ${w.duration ?? ""} ${w.description ?? ""}`),
    ...input.candidate.experience.map((w) => `${w.company} ${w.role} ${w.duration ?? ""} ${w.description ?? ""}`),
    ...input.candidate.projects.map(
      (p) => `${p.title} ${p.description} ${p.technologies.join(" ")}`
    ),
    input.startup.name,
    input.startup.industry,
    input.startup.description,
    input.startup.technologies.join(" "),
    input.startup.verifiedFacts.join(" "),
    input.founder.fullName,
    input.founder.designation,
    input.founder.professionalSummary,
    input.founder.education ?? "",
  ];
  return parts.join(" ").toLowerCase().replace(/[\s,–—-]+/g, " ");
}

/**
 * Validates generated email outputs against length, structure, anti-sales,
 * anti-cliché, and factual grounding requirements.
 */
export function validateGeneratedEmail(
  output: Pick<
    EmailGenerationOutput,
    | "subject"
    | "body"
    | "personalisationReason"
    | "candidateFactsUsed"
    | "companyFactsUsed"
  >,
  input: EmailGenerationInput
): EmailValidationResult {
  const issues: string[] = [];
  const wordCount = countEmailWords(output.body);
  const paragraphs = extractEmailBodyParagraphs(output.body);
  const bodyLower = output.body.toLowerCase();
  const founderFirstName = getFirstName(input.founder.fullName);
  const candidateFirstName = getFirstName(input.candidate.fullName);

  if (wordCount < 145) {
    issues.push(
      `Email body is too short (${wordCount} words). Expand thoughtfully to 160-190 words across 4 short paragraphs without filler.`
    );
  } else if (wordCount > 210) {
    issues.push(
      `Email body is too long (${wordCount} words). Tighten to 160-190 words across 4 short paragraphs.`
    );
  }

  if (paragraphs.length < 3 || paragraphs.length > 5) {
    issues.push(
      `Expected 4 cohesive body paragraphs between greeting and sign-off, found ${paragraphs.length}.`
    );
  }

  if (/\bParagraph\s+[1-4]\b/i.test(output.body)) {
    issues.push("Do not include literal 'Paragraph 1/2/3/4' headings in the email body.");
  }

  if (!bodyLower.includes(input.startup.name.toLowerCase())) {
    issues.push(`Email must clearly mention ${input.startup.name}.`);
  }

  if (!bodyLower.includes(founderFirstName.toLowerCase())) {
    issues.push(`Greeting should address ${founderFirstName}.`);
  }

  if (!bodyLower.includes(candidateFirstName.toLowerCase())) {
    issues.push(`Email should introduce and close with ${input.candidate.fullName}.`);
  }

  if (/https?:\/\//i.test(output.body)) {
    issues.push("Do not include raw URLs/GitHub links in the email body.");
  }

  if (!/\b(intern|internship|engineer|engineering|opportunity|opportunities|role|roles|contribute|team)\b/i.test(output.body)) {
    issues.push("Must clearly ask about an internship or engineering role opportunity.");
  }

  for (const rule of BANNED_PHRASES) {
    if (rule.pattern.test(output.body) || rule.pattern.test(output.subject)) {
      issues.push(rule.reason);
    }
  }

  const hasWorkOrProjects =
    input.candidate.internships.length > 0 ||
    input.candidate.experience.length > 0 ||
    input.candidate.projects.length > 0;
  if (hasWorkOrProjects) {
    const candidateEntities = [
      ...input.candidate.internships.map((w) => w.company),
      ...input.candidate.experience.map((w) => w.company),
      ...input.candidate.projects.map((p) => p.title.split(/\s+[-–—]\s+/)[0].trim()),
    ].filter((e) => e.length >= 3);

    const mentionsRealEntity = candidateEntities.some((entity) => {
      const shortName = entity.split(/\s+/)[0].replace(/[^a-z0-9.]/gi, "");
      return (
        bodyLower.includes(entity.toLowerCase()) ||
        (shortName.length >= 4 && bodyLower.includes(shortName.toLowerCase()))
      );
    });
    if (!mentionsRealEntity) {
      issues.push("Must ground at least one real project or work experience from the candidate profile.");
    }
  }

  // Check explicit numeric metrics against source corpus so Groq cannot hallucinate metrics
  const corpus = buildSourceCorpus(input);
  const compactCorpus = corpus.replace(/\s+/g, "");
  const bodyMetrics = extractNumericMetricTokens(output.body);
  for (const metric of bodyMetrics) {
    const numericStem = metric.match(/^\d+(?:\.\d+)?/)?.[0];
    if (!numericStem) continue;
    if (!compactCorpus.includes(numericStem)) {
      issues.push(
        `Ungrounded numeric metric "${metric}" does not appear in candidate or company records.`
      );
    }
  }

  // Prevent attributing startup-only technologies (e.g. Terraform, Kubernetes, PHP) to the candidate
  const candidateCorpus = [
    input.candidate.skills.join(" "),
    input.candidate.headline ?? "",
    input.candidate.bio ?? "",
    ...input.candidate.internships.map((w) => `${w.role} ${w.company} ${w.description ?? ""}`),
    ...input.candidate.experience.map((w) => `${w.role} ${w.company} ${w.description ?? ""}`),
    ...input.candidate.projects.map(
      (p) => `${p.title} ${p.description} ${p.technologies.join(" ")}`
    ),
  ]
    .join(" ")
    .toLowerCase();

  for (const tech of input.startup.technologies) {
    const techLower = tech.toLowerCase();
    if (techLower.length < 3 || candidateCorpus.includes(techLower)) continue;
    const escapedTech = techLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const falseClaimRegex = new RegExp(
      `\\b(i|my)\\b[^.!?\\n]{0,65}\\b(worked with|used|using|built(?:[^.!?\\n]{0,25})with|experience with|experience in|skills include)\\b[^.!?\\n]{0,35}\\b${escapedTech}\\b`,
      "i"
    );
    if (falseClaimRegex.test(output.body)) {
      issues.push(
        `Do not claim candidate experience with "${tech}", which belongs only to ${input.startup.name}'s stack and not the candidate profile.`
      );
    }
  }

  if (output.personalisationReason.trim().length < 20) {
    issues.push("personalisationReason must specifically connect company focus to candidate experience.");
  }

  if (!output.candidateFactsUsed || output.candidateFactsUsed.length === 0) {
    issues.push("candidateFactsUsed must list at least one candidate fact used.");
  }

  if (!output.companyFactsUsed || output.companyFactsUsed.length === 0) {
    issues.push("companyFactsUsed must list at least one company detail used.");
  }

  return {
    valid: issues.length === 0,
    wordCount,
    paragraphCount: paragraphs.length,
    issues,
  };
}

function buildDomainHookAndTechnicalBackground(
  input: EmailGenerationInput,
  founderFirstName: string,
  skillsText: string
): { paragraph1: string; paragraph2: string } {
  const { startup } = input;
  const industryLower = startup.industry.toLowerCase();
  const descLower = startup.description.toLowerCase();
  const focus = buildStartupFocusClause(startup);
  const intro = buildCandidateBackgroundSentence(input);

  if (industryLower.includes("developer") || descLower.includes("open-source")) {
    return {
      paragraph1: `${intro}. I am writing because ${startup.name}'s work on ${focus} caught my interest as someone who enjoys building developer-facing tools and structured API integrations.`,
      paragraph2: `My core engineering stack centers on ${skillsText}. I spend most of my time connecting typed frontend interfaces cleanly to backend services, data models, and execution workflows.`,
    };
  }

  if (descLower.includes("gpu") || descLower.includes("cloud infrastructure") || descLower.includes("mlops")) {
    return {
      paragraph1: `${intro}. I wanted to reach out after reading about ${startup.name}'s focus on ${focus} and how your team approaches reliable enterprise AI workloads.`,
      paragraph2: `Technically, I work across backend systems and applied ML with ${skillsText}. I enjoy debugging latency bottlenecks, containerizing services, and building pipelines that stay dependable under load.`,
    };
  }

  if (industryLower.includes("artificial intelligence") || descLower.includes("indian language") || descLower.includes("indic")) {
    return {
      paragraph1: `${intro}. I am reaching out because ${startup.name}'s focus on ${focus}—alongside ${founderFirstName}'s work across Indian language AI systems—aligns closely with the NLP projects I have been building.`,
      paragraph2: `My technical background combines Python ML tooling and backend engineering using ${skillsText}, covering model fine-tuning, asynchronous inference pipelines, and production service orchestration.`,
    };
  }

  if (industryLower.includes("fintech") || descLower.includes("payment")) {
    return {
      paragraph1: `${intro}. I wanted to contact you directly regarding engineering opportunities at ${startup.name}, given your focus on payment checkouts, payouts, and developer-friendly financial APIs.`,
      paragraph2: `On the engineering side, I work primarily as a backend-leaning developer with ${skillsText}, focusing on predictable REST APIs, relational data integrity, and failure-safe transaction handling.`,
    };
  }

  if (industryLower.includes("saas") || descLower.includes("billing") || descLower.includes("subscription")) {
    return {
      paragraph1: `${intro}. I am writing because ${startup.name}'s work powering ${focus} stands out to me—handling billing state, invoicing workflows, and integrations reliably is an area I enjoy working on.`,
      paragraph2: `My technical experience spans backend and full-stack development with ${skillsText}, with particular emphasis on transactional schemas, service reliability, and clean API contracts.`,
    };
  }

  return {
    paragraph1: `${intro}. I wanted to write directly after learning about ${startup.name}'s work on ${focus} and explore engineering opportunities on your team.`,
    paragraph2: `My technical background covers backend and full-stack development across ${skillsText}, taking features from schema and API design through production testing.`,
  };
}

function formatWorkOrProjectParagraph(
  work: EmailGenerationInput["candidate"]["internships"][number] | undefined,
  secondaryWork: EmailGenerationInput["candidate"]["internships"][number] | undefined,
  project: EmailGenerationInput["candidate"]["projects"][number] | undefined,
  startup: EmailGenerationInput["startup"]
): { paragraph: string; usedFacts: string[] } {
  const sentences: string[] = [];
  const usedFacts: string[] = [];

  if (work) {
    const bullets = splitCleanBullets(work.description).sort(
      (a, b) => scoreRelevanceToStartup(b, startup) - scoreRelevanceToStartup(a, startup)
    );
    const bestBullet = bullets[0] ? cleanBulletToProse(bullets[0]) : null;
    if (bestBullet) {
      sentences.push(`During my time as a ${work.role} at ${work.company}, I ${bestBullet}.`);
      usedFacts.push(`${work.role} at ${work.company}: ${bestBullet}`);
    } else {
      sentences.push(
        `During my ${work.role} role at ${work.company}, I built and maintained backend APIs and product workflows.`
      );
      usedFacts.push(`${work.role} at ${work.company}`);
    }
  }

  const projectScore = project
    ? scoreRelevanceToStartup(
        `${project.title} ${project.description} ${project.technologies.join(" ")}`,
        startup
      )
    : 0;
  const secondaryWorkScore = secondaryWork
    ? scoreRelevanceToStartup(
        `${secondaryWork.role} ${secondaryWork.company} ${secondaryWork.description ?? ""}`,
        startup
      )
    : 0;

  // Pick a relevant project if it actually fits this company (or if candidate has no work history);
  // otherwise use a second relevant work experience or a second highlight from primary work.
  if (project && (!work || (projectScore >= 5 && projectScore >= secondaryWorkScore))) {
    const cleanTitle = project.title.split(/\s+[-–—]\s+/)[0].trim();
    const projectTech = project.technologies.slice(0, 3).join(", ");
    const projBullets = splitCleanBullets(project.description).sort(
      (a, b) => scoreRelevanceToStartup(b, startup) - scoreRelevanceToStartup(a, startup)
    );
    const projHighlight = projBullets[0] ? cleanBulletToProse(projBullets[0]) : null;

    if (projHighlight) {
      sentences.push(
        `Separately, I built ${cleanTitle}${projectTech ? ` (${projectTech})` : ""}, where I ${projHighlight}.`
      );
      usedFacts.push(`${cleanTitle}: ${projHighlight}`);
    } else {
      sentences.push(
        `Separately, I built ${cleanTitle}${projectTech ? ` using ${projectTech}` : ""}, focusing on clean backend architecture.`
      );
      usedFacts.push(`${cleanTitle} (${projectTech})`);
    }
  } else if (secondaryWork) {
    const secBullets = splitCleanBullets(secondaryWork.description).sort(
      (a, b) => scoreRelevanceToStartup(b, startup) - scoreRelevanceToStartup(a, startup)
    );
    const secHighlight = secBullets[0] ? cleanBulletToProse(secBullets[0]) : null;
    if (secHighlight) {
      sentences.push(
        `Before that, as a ${secondaryWork.role} at ${secondaryWork.company}, I ${secHighlight}.`
      );
      usedFacts.push(`${secondaryWork.role} at ${secondaryWork.company}: ${secHighlight}`);
    }
  } else if (work) {
    const workBullets = splitCleanBullets(work.description).sort(
      (a, b) => scoreRelevanceToStartup(b, startup) - scoreRelevanceToStartup(a, startup)
    );
    const secondBullet = workBullets[1] ? cleanBulletToProse(workBullets[1]) : null;
    if (secondBullet) {
      sentences.push(`In that same team, I also ${secondBullet}.`);
      usedFacts.push(`${work.company}: ${secondBullet}`);
    }
  }

  if (sentences.length === 0) {
    sentences.push(
      `Across my coursework and independent engineering projects, I have focused on designing clean APIs, structuring relational and document data models, and testing backend services end-to-end.`
    );
    usedFacts.push("Computer Engineering coursework and backend projects");
  }

  return {
    paragraph: sentences.join(" "),
    usedFacts,
  };
}

/**
 * Deterministic 4-paragraph (150–200 word) email fallback when Groq is unavailable,
 * unconfigured, or fails quality validation.
 */
export function generateTemplateEmail(
  input: EmailGenerationInput,
  fallbackReason?: string
): EmailGenerationOutput {
  const {
    founderFirstName,
    candidateName,
    relevantSkills,
    rankedWork,
    rankedProjects,
    companyFacts,
    startupFocus,
  } = buildContextSelection(input);

  const selectedSkills = relevantSkills.slice(0, 4);
  const skillsText =
    selectedSkills.length >= 2
      ? `${selectedSkills.slice(0, -1).join(", ")}, and ${selectedSkills[selectedSkills.length - 1]}`
      : selectedSkills[0] || "full-stack and backend development";

  const { paragraph1, paragraph2 } = buildDomainHookAndTechnicalBackground(
    input,
    founderFirstName,
    skillsText
  );

  const topWork = rankedWork[0];
  const secondaryWork = rankedWork[1];
  const topProject = rankedProjects[0];
  const { paragraph: paragraph3, usedFacts } = formatWorkOrProjectParagraph(
    topWork,
    secondaryWork,
    topProject,
    input.startup
  );

  const cleanRole = input.desiredRole.trim();
  const roleAsk = /\b(role|opportunity|position|internship)\b/i.test(cleanRole)
    ? /^(a|an)\s+/i.test(cleanRole)
      ? cleanRole
      : `an ${cleanRole}`
    : /intern/i.test(cleanRole)
    ? `a ${cleanRole} opportunity`
    : `an engineering internship or ${cleanRole} role`;

  const industryLower = input.startup.industry.toLowerCase();
  const paragraph4 = industryLower.includes("artificial intelligence")
    ? `I would welcome the chance to explore ${roleAsk} at ${input.startup.name} and contribute directly to your engineering team. Thank you for considering my note—if there is an opening that fits, I would gladly share my resume.`
    : industryLower.includes("fintech") || industryLower.includes("saas")
    ? `I am eager to explore ${roleAsk} on the ${input.startup.name} engineering team where I can help build reliable backend services and learn alongside your engineers. Thank you for your time—please let me know if there might be a fit.`
    : `I would be glad to explore ${roleAsk} at ${input.startup.name} where I can contribute to production systems and grow alongside your engineering team. Thank you for your time—if there may be a fit, I would be happy to share my resume.`;

  const subjectTemplates = [
    `Exploring engineering opportunities at ${input.startup.name}`,
    `Interested in ${input.desiredRole} roles at ${input.startup.name}`,
    `Reaching out regarding engineering opportunities at ${input.startup.name}`,
  ];
  const subjectIndex =
    input.style === "warm" ? 2 : input.style === "concise" ? 1 : 0;
  const subject = subjectTemplates[subjectIndex];

  const body = [
    `Hi ${founderFirstName},`,
    "",
    paragraph1,
    "",
    paragraph2,
    "",
    paragraph3,
    "",
    paragraph4,
    "",
    "Best regards,",
    candidateName,
  ].join("\n");

  const candidateFactsUsed = [
    ...usedFacts,
    `Core relevant skills: ${skillsText}`,
  ].slice(0, 5);

  const companyFactsUsed =
    companyFacts.length > 0
      ? companyFacts.slice(0, 3)
      : [`${input.startup.name} builds in ${input.startup.industry} (${startupFocus}).`];

  const personalisationAngle = `${input.startup.name}'s ${input.startup.industry.toLowerCase()} focus connected with ${topWork?.company || topProject?.title || skillsText}`;
  const personalisationReason = `Connects ${input.startup.name}'s work on ${startupFocus} with your background in ${skillsText}${
    topWork ? ` and experience at ${topWork.company}` : ""
  }.`;

  return {
    subject: sanitizeText(subject, 180),
    body: sanitizeText(body, 4000),
    personalisationAngle: sanitizeText(personalisationAngle, 320),
    personalisationReason: sanitizeText(personalisationReason, 900),
    candidateFactsUsed: candidateFactsUsed.map((f) => sanitizeText(f, 300)),
    companyFactsUsed: companyFactsUsed.map((f) => sanitizeText(f, 300)),
    wordCount: countEmailWords(body),
    generationMethod: "template_fallback",
    modelUsed: null,
    fallbackReason,
  };
}

class GroqEmailProvider implements EmailGenerationProvider {
  async generate(input: EmailGenerationInput): Promise<EmailGenerationOutput> {
    const env = getEnv();
    const apiKey = env.GROQ_API_KEY;
    if (!apiKey) {
      return generateTemplateEmail(
        input,
        "GROQ_API_KEY is not configured; used deterministic template engine."
      );
    }

    const modelList = Array.from(
      new Set([getGroqModel(), "openai/gpt-oss-120b", "qwen/qwen3.8-27b"])
    );
    const {
      founderFirstName,
      relevantSkills,
      rankedWork,
      rankedProjects,
      companyFacts,
    } = buildContextSelection(input);

    const payloadContext = {
      emailObjective:
        "Engineering student / developer reaching out directly to a startup founder to explore an engineering internship or early-career software engineering role. NOT a B2B sales pitch or service offer.",
      desiredRole: input.desiredRole,
      desiredLengthWords: "150-200 words (aim for 165-185 words across 4 clear short paragraphs)",
      candidate: {
        name: input.candidate.fullName,
        location: input.candidate.location,
        education: input.candidate.education.slice(0, 2),
        headline: input.candidate.headline,
        relevantSkills,
        workExperiences: rankedWork.slice(0, 2).map((w) => ({
          role: w.role,
          company: w.company,
          duration: w.duration,
          highlights: splitCleanBullets(w.description).slice(0, 4),
        })),
        projects: rankedProjects.slice(0, 2).map((p) => ({
          title: p.title,
          technologies: p.technologies.slice(0, 6),
          highlights: splitCleanBullets(p.description).slice(0, 3),
        })),
      },
      startup: {
        name: input.startup.name,
        industry: input.startup.industry,
        location: input.startup.location,
        description: input.startup.description,
        technologies: input.startup.technologies.slice(0, 7),
        targetRoles: input.startup.targetRoles?.slice(0, 5) ?? [],
        verifiedFacts: input.startup.verifiedFacts,
      },
      founder: {
        fullName: input.founder.fullName,
        firstName: founderFirstName,
        designation: input.founder.designation,
        background: input.founder.professionalSummary,
      },
      matchSummary: input.match.summaryReason,
      verifiedCompanyFacts: companyFacts,
    };

    const systemPrompt = [
      "You write thoughtful, genuine cold emails from an engineering student/developer in India to Indian startup founders exploring engineering internship or software engineering opportunities.",
      "CRITICAL ROLE FRAMING: The sender is an individual engineering candidate looking to join/contribute as an intern or engineer—NEVER a vendor, agency, freelancer, or business pitching services.",
      "",
      "EXACT EMAIL STRUCTURE (TARGET 150-200 WORDS IN BODY, AIM FOR 165-185 WORDS):",
      "Greeting: Hi <founder.firstName>,",
      "",
      "Paragraph 1 — Introduction & company-specific reason (35-45 words):",
      "- Introduce the candidate naturally (name, engineering degree/background).",
      "- Explain clearly why reaching out specifically to this startup/founder using verified company details. No mass-email opening, no invented problems, no pretending they used the product.",
      "",
      "Paragraph 2 — Technical background (35-45 words):",
      "- Highlight the subset of candidate skills that genuinely matter for THIS company's engineering work.",
      "- Do NOT dump the full resume skill list.",
      "",
      "Paragraph 3 — Relevant work and projects (50-65 words):",
      "- Explain 1-2 genuinely relevant work experiences or projects from the JSON context (select ONLY what fits this company).",
      "- Describe what was actually built, what engineering/architecture problems were involved, and how it connects to the company's domain.",
      "- STRICT FACTUAL GROUNDING: Never invent numbers, metrics, latency improvements, percentages, or responsibilities not explicitly present in the JSON context. Never attribute a technology from startup.technologies (such as Terraform, Kubernetes, PHP, Spring Boot, or CUDA) to the candidate if it does not appear in the candidate JSON.",
      "",
      "Paragraph 4 — Clear, natural ask (25-35 words):",
      "- Express interest in an engineering internship or software engineering opportunity on their team.",
      "- Close politely and naturally without forcing a 'quick 10-minute chat' request.",
      "",
      "Sign-off: Best regards,\\n<candidate.name>",
      "",
      "SUBJECT LINE STYLE (natural & clear):",
      "- Examples: 'Exploring engineering opportunities at Appsmith', 'Interested in engineering roles at Sarvam AI', 'Reaching out regarding opportunities at Neysa'",
      "",
      "STRICTLY FORBIDDEN:",
      "- B2B sales phrases ('our services', 'help your business', 'clients', 'agency', 'demo').",
      "- AI clichés ('deeply inspired', 'passionate about leveraging', 'revolutionary platform', 'thoroughly impressed', 'incredible work', 'pick your brain', 'aligns perfectly with your vision', 'game-changer').",
      "- Generic 10-minute call asks, raw GitHub/HTTP URLs in the body, ungrounded metrics, or internal rationale inside the email body.",
      "- Literal labels like 'Paragraph 1:' inside the email.",
      "",
      "OUTPUT JSON FORMAT ONLY:",
      "{",
      '  "subject": string,',
      '  "body": string,',
      '  "personalisationAngle": string (short 1-line label),',
      '  "personalisationReason": string (2 crisp sentences explaining which company detail was used and which candidate experience was connected),',
      '  "candidateFactsUsed": string[] (2-4 specific candidate skills/experiences/projects referenced),',
      '  "companyFactsUsed": string[] (2-3 specific company/founder details referenced)',
      "}",
    ].join("\n");

    const parseGroqJson = (
      rawContent: string,
      activeModel: string
    ): EmailGenerationOutput | null => {
      const cleaned = rawContent
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      const candidateJson = jsonMatch ? jsonMatch[0] : cleaned;
      const parsedJson = JSON.parse(candidateJson) as unknown;
      const validated = groqOutputSchema.safeParse(parsedJson);
      if (!validated.success) return null;

      const body = sanitizeText(validated.data.body, 4000);
      return {
        subject: sanitizeText(validated.data.subject, 180),
        body,
        personalisationAngle: sanitizeText(validated.data.personalisationAngle, 320),
        personalisationReason: sanitizeText(validated.data.personalisationReason, 900),
        candidateFactsUsed: (validated.data.candidateFactsUsed ?? []).map((s) => sanitizeText(s, 300)),
        companyFactsUsed: (validated.data.companyFactsUsed ?? []).map((s) => sanitizeText(s, 300)),
        wordCount: countEmailWords(body),
        generationMethod: "ai",
        modelUsed: activeModel,
      };
    };

    try {
      const callGroq = async (
        activeModel: string,
        useJsonMode: boolean,
        messages: Array<{ role: "system" | "user"; content: string }>
      ) =>
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: activeModel,
            temperature: 0.35,
            max_tokens: 1800,
            ...(activeModel.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
            ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
            messages,
          }),
          signal: AbortSignal.timeout(20000),
        });

      let correctiveNote = "";
      let lastFallbackReason = "AI output failed quality validation; used deterministic template fallback.";
      let modelIdx = 0;

      for (let attempt = 1; attempt <= 3; attempt++) {
        const activeModel = modelList[Math.min(modelIdx, modelList.length - 1)];
        const userMessage = correctiveNote
          ? `Write the cold email using ONLY this verified JSON context.\n\nCORRECTION REQUIRED FROM PREVIOUS ATTEMPT:\n${correctiveNote}\n\nVerified Context:\n${JSON.stringify(payloadContext)}`
          : `Write a thoughtful 150-200 word (4-paragraph) cold email using ONLY this verified context:\n${JSON.stringify(payloadContext)}`;

        const messages: Array<{ role: "system" | "user"; content: string }> = [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ];

        let response = await callGroq(activeModel, true, messages);
        if (response.status === 400) {
          response = await callGroq(activeModel, false, messages);
        }

        if (!response.ok) {
          let errDetail = `HTTP ${response.status}`;
          try {
            const errJson = (await response.json()) as {
              error?: { message?: string };
            };
            if (errJson?.error?.message) {
              errDetail = `${errDetail}: ${errJson.error.message.slice(0, 120)}`;
            }
          } catch {
            // ignore error payload parse failures
          }
          lastFallbackReason = `Groq API returned ${errDetail}; used deterministic template fallback.`;
          if ((response.status === 429 || response.status === 404) && modelIdx + 1 < modelList.length) {
            modelIdx += 1;
            continue;
          }
          return generateTemplateEmail(input, lastFallbackReason);
        }

        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawContent = data.choices?.[0]?.message?.content;
        if (!rawContent) {
          lastFallbackReason = "Groq returned an empty response.";
          correctiveNote = "Previous response was empty. Return valid JSON matching the exact schema.";
          continue;
        }

        let parsedOutput: EmailGenerationOutput | null = null;
        try {
          parsedOutput = parseGroqJson(rawContent, activeModel);
        } catch {
          parsedOutput = null;
        }

        if (!parsedOutput) {
          lastFallbackReason = "Groq output failed schema validation.";
          correctiveNote =
            "Previous response was not valid JSON or missed required fields (subject, body, personalisationAngle, personalisationReason, candidateFactsUsed, companyFactsUsed). Ensure body is 155-190 words across 4 paragraphs.";
          continue;
        }

        const quality = validateGeneratedEmail(parsedOutput, input);
        if (quality.valid) {
          return parsedOutput;
        }

        lastFallbackReason = `Validation failed (${quality.issues.join("; ")}); used deterministic template fallback.`;
        correctiveNote = [
          `Your previous draft had ${quality.wordCount} words and ${quality.paragraphCount} body paragraphs.`,
          "Fix all of the following issues strictly without adding meaningless filler:",
          ...quality.issues.map((issue) => `- ${issue}`),
        ].join("\n");
      }

      return generateTemplateEmail(input, lastFallbackReason);
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : "Groq request failed or timed out";
      return generateTemplateEmail(
        input,
        `AI generation unavailable (${reason}); used deterministic template fallback.`
      );
    }
  }
}

const defaultProvider: EmailGenerationProvider = new GroqEmailProvider();

export async function generateOutreachEmail(
  input: EmailGenerationInput,
  provider: EmailGenerationProvider = defaultProvider
): Promise<EmailGenerationOutput> {
  return provider.generate(input);
}
