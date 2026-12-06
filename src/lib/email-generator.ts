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
  >;
  startup: Pick<
    IStartup,
    "name" | "industry" | "location" | "description" | "fundingStage" | "technologies" | "verifiedFacts" | "website"
  >;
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
  generationMethod: EmailGenerationMethod;
  modelUsed: string | null;
  fallbackReason?: string;
}

export interface EmailGenerationProvider {
  generate(input: EmailGenerationInput): Promise<EmailGenerationOutput>;
}

const groqOutputSchema = z.object({
  subject: z.string().min(5).max(180),
  body: z.string().min(40).max(3000),
  personalisationAngle: z.string().min(8).max(300),
  personalisationReason: z.string().min(12).max(700),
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
  clickhouse: "ClickHouse",
  kafka: "Kafka",
  redis: "Redis",
  opentelemetry: "OpenTelemetry",
  microservices: "Microservices",
  "ai agents": "AI Agents",
  solidity: "Solidity",
  sql: "SQL",
};

function formatSkillsForProse(rawSkills: string[], candidateSkills: string[]): string[] {
  return rawSkills.map((s) => {
    const lower = s.toLowerCase();
    if (SKILL_DISPLAY_MAP[lower]) return SKILL_DISPLAY_MAP[lower];
    const original = candidateSkills.find((cs) => cs.toLowerCase() === lower);
    if (original) return original;
    return s.charAt(0).toUpperCase() + s.slice(1);
  });
}

function getFirstName(fullName: string): string {
  const cleaned = fullName.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, "").trim();
  return cleaned.split(/\s+/)[0] || fullName;
}

function buildStartupFocusPhrase(startup: EmailGenerationInput["startup"]): string {
  const nonTriviaFact = startup.verifiedFacts.find(
    (f) => !/^(founded|started|launched|incubated)\s+(in|as|at|by)\b/i.test(f.trim())
  );
  if (nonTriviaFact) {
    return nonTriviaFact
      .replace(/\.$/, "")
      .replace(
        /^(Maintains|Provides|Builds|Develops|Specializes in|Operates|Offers|Uses|Focuses on|Deploys|Automates|Integrates)\s+/i,
        (m) => m.toLowerCase()
      );
  }

  const firstSentence = startup.description.split(/\.\s+/)[0]?.replace(/\.$/, "") ?? "";
  if (firstSentence) {
    return firstSentence.charAt(0).toLowerCase() + firstSentence.slice(1);
  }
  return `what ${startup.name} is building in ${startup.industry}`;
}

function scoreRelevanceToStartup(text: string, startup: EmailGenerationInput["startup"]): number {
  const startupTokens = new Set(
    `${startup.name} ${startup.industry} ${startup.description} ${startup.technologies.join(" ")}`
      .toLowerCase()
      .split(/[^a-z0-9.+#]+/)
      .filter((w) => w.length >= 2)
  );
  const words = text.toLowerCase().split(/[^a-z0-9.+#]+/);
  return words.reduce((acc, w) => (startupTokens.has(w) ? acc + 1 : acc), 0);
}

function splitCleanBullets(description: string | null | undefined): string[] {
  if (!description) return [];
  return description
    .split(/\r?\n|•/)
    .map((line) => line.replace(/^[•◦▪\-*\s]+/, "").trim())
    .filter((line) => line.length >= 12);
}

function extractSingleHighlightClause(
  description: string | null | undefined,
  startup: EmailGenerationInput["startup"]
): string | null {
  const bullets = splitCleanBullets(description);
  if (bullets.length === 0) return null;

  let bestBullet = bullets[0];
  let bestScore = -1;
  for (const b of bullets) {
    const score = scoreRelevanceToStartup(b, startup);
    if (score > bestScore) {
      bestScore = score;
      bestBullet = b;
    }
  }

  let concise = bestBullet.split(/[.;]\s+/)[0]?.trim() || bestBullet;
  if (concise.length > 155) {
    concise = concise.slice(0, 152).replace(/\s+\S*$/, "");
  }
  concise = concise.replace(/\.$/, "");

  if (
    /^[A-Z][a-z]+/.test(concise) &&
    !/^(AWS|API|APIs|UI|UX|AI|ML|LLM|SQL|REST|Go|React)\b/.test(concise)
  ) {
    concise = concise.charAt(0).toLowerCase() + concise.slice(1);
  }
  return concise;
}

function pickGroundedCandidateDetails(input: EmailGenerationInput) {
  const matchedRaw =
    input.match.breakdown.find((b) => b.key === "skillOverlap")?.matchedItems ?? [];
  const rawSkills =
    matchedRaw.length > 0 ? matchedRaw.slice(0, 3) : input.candidate.skills.slice(0, 3);
  const primarySkills = formatSkillsForProse(rawSkills, input.candidate.skills);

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

  const topWork = rankedWork[0] ?? null;
  const topProject = rankedProjects[0] ?? null;
  const topEdu = input.candidate.education[0] ?? null;

  const workHighlight = extractSingleHighlightClause(topWork?.description, input.startup);
  const projectHighlight = extractSingleHighlightClause(topProject?.description, input.startup);
  const startupFocus = buildStartupFocusPhrase(input.startup);

  return {
    founderFirstName: getFirstName(input.founder.fullName),
    candidateName: input.candidate.fullName,
    primarySkills,
    topWork,
    topProject,
    topEdu,
    workHighlight,
    projectHighlight,
    rankedWork,
    rankedProjects,
    startupFocus,
  };
}

/**
 * Deterministic template-based email generator used whenever Groq is unconfigured,
 * unavailable, rate-limited, times out, or fails validation.
 */
export function generateTemplateEmail(
  input: EmailGenerationInput,
  fallbackReason?: string
): EmailGenerationOutput {
  const {
    founderFirstName,
    candidateName,
    primarySkills,
    topWork,
    topProject,
    topEdu,
    workHighlight,
    projectHighlight,
    startupFocus,
  } = pickGroundedCandidateDetails(input);

  const skillsPhrase =
    primarySkills.length > 0 ? primarySkills.join(", ") : "full-stack engineering";

  const proofSentence = topWork
    ? `At ${topWork.company} as a ${topWork.role}, I ${
        workHighlight || `shipped production features with ${skillsPhrase}`
      }.`
    : topProject
    ? `I recently built ${topProject.title} (${
        topProject.technologies.slice(0, 3).join(", ") || skillsPhrase
      })${projectHighlight ? `, where I ${projectHighlight}` : ""}.`
    : topEdu
    ? `I am studying ${topEdu.degree} at ${topEdu.college} and building projects with ${skillsPhrase}.`
    : `I spend most of my time shipping products with ${skillsPhrase}.`;

  const portfolioLine = input.candidate.portfolioUrl
    ? `GitHub: ${input.candidate.portfolioUrl}`
    : input.candidate.linkedinUrl
    ? `LinkedIn: ${input.candidate.linkedinUrl}`
    : "";

  let subject = "";
  let body = "";

  if (input.style === "concise") {
    subject = `${input.desiredRole} at ${input.startup.name} — ${candidateName}`;
    body = [
      `Hi ${founderFirstName},`,
      "",
      `I have been following ${input.startup.name}'s work on ${startupFocus}.`,
      "",
      `${proofSentence} I work primarily with ${skillsPhrase}, and I am looking for ${input.desiredRole} roles where I can ship product directly.`,
      ...(portfolioLine ? ["", portfolioLine] : []),
      "",
      `Open to a quick 10-minute chat if you are hiring for the engineering team?`,
      "",
      `Best,`,
      candidateName,
    ].join("\n");
  } else if (input.style === "warm") {
    subject = `Building in ${input.startup.industry} — ${input.desiredRole} note`;
    body = [
      `Hi ${founderFirstName},`,
      "",
      `What ${input.startup.name} is tackling around ${startupFocus} caught my attention—especially how much engineering nuance sits behind making that seamless for users.`,
      "",
      `${proofSentence} Most of my recent work is in ${skillsPhrase}.`,
      ...(portfolioLine ? ["", portfolioLine] : []),
      "",
      `If your team has room for a ${input.desiredRole} who likes owning problems end-to-end, would love to swap notes on a quick call.`,
      "",
      `Best,`,
      candidateName,
    ].join("\n");
  } else {
    subject = `${input.desiredRole} — ${candidateName} (${skillsPhrase})`;
    body = [
      `Hi ${founderFirstName},`,
      "",
      `I have been looking closely at ${input.startup.name}'s work on ${startupFocus} and wanted to reach out directly regarding ${input.desiredRole} opportunities.`,
      "",
      `${proofSentence} Across my recent builds, I have focused heavily on ${skillsPhrase}.`,
      ...(portfolioLine ? ["", portfolioLine] : []),
      "",
      `Would you be open to a brief 10-minute conversation or pointing me to the right person on your team?`,
      "",
      `Best,`,
      candidateName,
    ].join("\n");
  }

  const personalisationAngle = `${input.startup.industry} & ${skillsPhrase} alignment with ${input.startup.name}`;
  const personalisationReason = `Leads with ${input.startup.name}'s product focus and pairs it with your strongest relevant experience in ${skillsPhrase}${
    topWork ? ` (${topWork.role} at ${topWork.company})` : topProject ? ` (${topProject.title})` : ""
  }.`;

  return {
    subject: sanitizeText(subject, 180),
    body: sanitizeText(body, 3000),
    personalisationAngle: sanitizeText(personalisationAngle, 300),
    personalisationReason: sanitizeText(personalisationReason, 700),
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

    const model = getGroqModel();
    const styleGuidance: Record<EmailStyle, string> = {
      professional:
        "Crisp, confident peer-engineer tone. Direct hook about their product, 1-2 sharp proof points, low-friction CTA. 85-120 words.",
      concise:
        "Ultra-punchy and minimal. 65-95 words max. Zero fluff, straight to the build proof and ask.",
      warm:
        "Curious, conversational builder-to-builder tone. Sounds like a thoughtful engineer texting/emailing a founder they respect. 85-115 words.",
    };

    const { rankedWork, rankedProjects, startupFocus, primarySkills } =
      pickGroundedCandidateDetails(input);

    const payloadContext = {
      style: input.style,
      styleGuidance: styleGuidance[input.style],
      desiredRole: input.desiredRole,
      candidate: {
        name: input.candidate.fullName,
        location: input.candidate.location,
        relevantSkills: primarySkills,
        workExperiences: rankedWork.slice(0, 2).map((w) => ({
          role: w.role,
          company: w.company,
          highlights: splitCleanBullets(w.description).slice(0, 3),
        })),
        projects: rankedProjects.slice(0, 2).map((p) => ({
          title: p.title,
          technologies: p.technologies.slice(0, 6),
          highlights: splitCleanBullets(p.description).slice(0, 2),
        })),
        links: {
          githubOrPortfolio: input.candidate.portfolioUrl,
          linkedin: input.candidate.linkedinUrl,
        },
      },
      startup: {
        name: input.startup.name,
        industry: input.startup.industry,
        productFocus: startupFocus,
        technologies: input.startup.technologies.slice(0, 6),
      },
      founder: {
        firstName: getFirstName(input.founder.fullName),
        designation: input.founder.designation,
      },
    };

    const systemPrompt = [
      "You write high-signal cold emails from sharp engineers/builders to Indian startup founders.",
      "Goal: Write an email a busy founder actually enjoys reading and replies to—specific, punchy, human, zero fluff.",
      "",
      "HOW TO STRUCTURE IT:",
      "1. Hook (1-2 lines): Start directly with an insightful, grounded observation about the product/engineering problem the startup solves (NO sycophancy, NO 'I hope you're well', NO 'I'm X, a final-year B.Tech student...').",
      "2. Proof (2-3 lines): Pick ONLY the 1-2 most relevant engineering facts/metrics from the candidate's work/projects that matter to THIS startup's domain & stack. Do NOT mention unrelated projects just to fill space, and do NOT paste resume bullets.",
      "3. Ask (1 line + link + sign-off): Direct, low-friction close (e.g., 'Worth a quick 10-minute chat?' or 'Open to sharing more if your team is hiring?'), include GitHub/LinkedIn link if provided in context, and ALWAYS end with 'Best,\\n<candidate.name>'.",
      "",
      "BANNED AI-SLOP PHRASES (NEVER USE THESE):",
      "- 'I'm [Name], a final-year B.Tech student...'",
      "- 'hands-on experience building...'",
      "- 'sharpened my skills'",
      "- 'which I see are core to'",
      "- 'aligns with your tech stack'",
      "- 'support [Company]'s mission'",
      "- 'Please let me know a convenient time for a brief chat'",
      "- 'I'd love to discuss how my background...'",
      "- Reciting founding year, HQ city, or co-founders back to the founder.",
      "- Em-dash spam or generic flattery ('impressive', 'revolutionizing', 'passionate').",
      "",
      "EXAMPLE OF GOOD VOICE (do NOT copy facts from this example, use ONLY candidate/startup JSON context):",
      "Subject: Full Stack Engineer — cut AI agent costs 20% + sub-300ms payment APIs",
      "Hi Pranay,\\n\\nKeeping OpenTelemetry ingestion fast without forcing teams to pay Datadog-scale bills is a tricky systems problem—especially once trace volume spikes.\\n\\nAt Wedd.ai, I built sub-300ms payment APIs with idempotent webhooks and wired click-tracking across 1,000+ interactions. I'd love to bring that same ownership to SigNoz as a Full Stack Engineer.\\n\\nGitHub: https://github.com/example\\n\\nOpen to a quick 10-minute chat if your team is hiring?\\n\\nBest,\\nNaajis",
      "",
      "STRICT GROUNDING & ANTI-HALLUCINATION RULE: Every single number, percentage, latency, company name, project, and technology you mention MUST appear verbatim in the candidate or startup JSON below. NEVER invent extra percentages, bundle-size reductions, user counts, or claims not literally present in the JSON.",
      'Return ONLY valid JSON: { "subject": string, "body": string, "personalisationAngle": string, "personalisationReason": string }.',
    ].join("\n");

    const parseGroqJson = (rawContent: string): EmailGenerationOutput | null => {
      const cleaned = rawContent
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
      return {
        subject: sanitizeText(validated.data.subject, 180),
        body: sanitizeText(validated.data.body, 3000),
        personalisationAngle: sanitizeText(validated.data.personalisationAngle, 300),
        personalisationReason: sanitizeText(validated.data.personalisationReason, 700),
        generationMethod: "ai",
        modelUsed: model,
      };
    };

    try {
      const callGroq = async (useJsonMode: boolean) =>
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.25,
            max_tokens: 2048,
            ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Write a ${input.style} cold email using ONLY this verified context:\n${JSON.stringify(payloadContext)}`,
              },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        });

      let response = await callGroq(true);
      if (response.status === 400) {
        response = await callGroq(false);
      }

      if (!response.ok) {
        let errDetail = `HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as {
            error?: { message?: string; code?: string };
          };
          if (errJson?.error?.message) {
            errDetail = `${errDetail}: ${errJson.error.message.slice(0, 120)}`;
          }
        } catch {
          // ignore body parse failure
        }
        return generateTemplateEmail(
          input,
          `Groq API returned ${errDetail}; automatically used deterministic template fallback.`
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) {
        return generateTemplateEmail(
          input,
          "Groq API returned an empty response; used deterministic template fallback."
        );
      }

      const parsedOutput = parseGroqJson(rawContent);
      if (!parsedOutput) {
        return generateTemplateEmail(
          input,
          "Groq output failed schema validation; used deterministic template fallback."
        );
      }

      return parsedOutput;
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
