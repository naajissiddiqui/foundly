import { z } from "zod";
import type {
  EducationStatus,
  IEducationEntry,
  IExperienceEntry,
  IProjectEntry,
} from "@/models/CandidateProfile";
import { getEnv, getGroqModel } from "./env";
import { sanitizeHttpUrl, sanitizeStringList, sanitizeText } from "./sanitize";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ParsedResumeResult {
  fullName: string | null;
  email: string | null;
  location: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  skills: string[];
  education: IEducationEntry[];
  internships: IExperienceEntry[];
  experience: IExperienceEntry[];
  projects: IProjectEntry[];
  achievements: string[];
  rawTextPreview: string;
  warnings: string[];
}

const KNOWN_SKILLS = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "Go",
  "C++",
  "C#",
  "Ruby",
  "Rust",
  "PHP",
  "Kotlin",
  "Swift",
  "Solidity",
  "SQL",
  "React",
  "Next.js",
  "Vue.js",
  "Angular",
  "Node.js",
  "Express",
  "Django",
  "Flask",
  "FastAPI",
  "Spring Boot",
  "Ruby on Rails",
  "GraphQL",
  "REST APIs",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "ClickHouse",
  "Elasticsearch",
  "Docker",
  "Kubernetes",
  "AWS",
  "Google Cloud",
  "Azure",
  "Terraform",
  "Linux",
  "Git",
  "CI/CD",
  "Kafka",
  "PyTorch",
  "TensorFlow",
  "Scikit-learn",
  "Machine Learning",
  "Deep Learning",
  "NLP",
  "LLMs",
  "Computer Vision",
  "RAG",
  "AI Agents",
  "MLOps",
  "Data Science",
  "Pandas",
  "NumPy",
  "React Native",
  "Flutter",
  "Android",
  "iOS",
  "Figma",
  "Product Management",
  "UI/UX",
  "Microservices",
  "System Design",
  "OpenTelemetry",
  "Hardhat",
  "ethers.js",
  "Leaflet",
  "Supabase",
  "Firebase",
  "Prisma",
  "Mongoose",
  "WebSockets",
  "OAuth",
];

const INDIAN_CITIES = [
  "Bengaluru",
  "Bangalore",
  "Mumbai",
  "New Delhi",
  "Delhi",
  "Gurugram",
  "Gurgaon",
  "Noida",
  "Hyderabad",
  "Chennai",
  "Pune",
  "Kolkata",
  "Ahmedabad",
  "Surat",
  "Jaipur",
  "Indore",
  "Kochi",
  "Chandigarh",
];

const MONTHS_PATTERN =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

const DATE_RANGE_REGEX = new RegExp(
  `(?:${MONTHS_PATTERN}\\.?\\s+20\\d{2}\\s*[-–—to]+\\s*(?:Present|Current|Expected\\s*20\\d{2}|${MONTHS_PATTERN}\\.?\\s+20\\d{2})|20\\d{2}\\s*[-–—to]+\\s*(?:Present|Current|Expected\\s*20\\d{2}|20\\d{2})|(?:Expected|Graduating)\\s+20\\d{2})`,
  "i"
);

const ROLE_KEYWORDS =
  /\b(intern|trainee|apprentice|engineer|developer|architect|analyst|scientist|manager|designer|lead|associate|consultant|researcher|fellow|member|founder)\b/i;

const BULLET_PREFIX_REGEX = /^[•◦▪▫●○■□▸▹➢➤\-*]\s*/;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractSkillsFromText(text: string): string[] {
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = escapeRegex(skill);
    const pattern = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, "i");
    if (pattern.test(text)) {
      found.push(skill);
    }
  }
  return sanitizeStringList(found, 40, 60);
}

interface TextItemLike {
  str?: string;
  width?: number;
  transform?: number[];
}

/**
 * Reconstructs visual lines from PDF.js text items using (y, x) coordinates,
 * preserving single-line rows (even with right-aligned dates) and fixing PDF hyphenation.
 */
async function extractVisualLinesAndLinks(buffer: Buffer): Promise<{
  lines: string[];
  rawText: string;
  links: string[];
}> {
  const { getDocumentProxy, extractLinks } = await import("unpdf");

  const [pdf, linksResult] = await Promise.all([
    getDocumentProxy(new Uint8Array(buffer)),
    extractLinks(new Uint8Array(buffer)).catch(() => ({ links: [] as string[][] })),
  ]);

  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = (textContent.items as TextItemLike[]).filter(
      (item) => typeof item.str === "string" && item.str.trim().length > 0 && Array.isArray(item.transform)
    );

    // Group items by baseline y coordinate (tolerance +-2.5pt)
    const rows: Array<{ y: number; items: Array<{ x: number; width: number; str: string }> }> = [];

    for (const item of items) {
      const x = item.transform![4] ?? 0;
      const y = item.transform![5] ?? 0;
      const width = item.width ?? item.str!.length * 4;
      const str = item.str!;

      let row = rows.find((r) => Math.abs(r.y - y) <= 2.5);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, width, str });
    }

    // Top-to-bottom on page (descending PDF y)
    rows.sort((a, b) => b.y - a.y);

    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let line = "";
      let prevEndX = -Infinity;

      for (const piece of row.items) {
        const text = piece.str;
        if (prevEndX === -Infinity) {
          line = text;
        } else {
          const gap = piece.x - prevEndX;
          if (gap > 14) {
            line += `   ${text}`;
          } else if (gap > 1.2 && !line.endsWith(" ") && !text.startsWith(" ")) {
            line += ` ${text}`;
          } else {
            line += text;
          }
        }
        prevEndX = Math.max(prevEndX, piece.x + piece.width);
      }

      const cleaned = line
        .replace(/\s+/g, " ")
        .trim()
        // Fix soft-hyphen wrap artifacts like "idem- potent" or "work- flows"
        .replace(/\b(idem|work|high|sub|micro|full|back|front|end|real|multi|cross|auto|pre|post|over|under)-\s+([a-z]{2,})\b/gi, "$1$2")
        .replace(/([a-z]{2,})-\s+([a-z]{2,})/g, "$1-$2");

      if (cleaned) {
        allLines.push(cleaned);
      }
    }
  }

  // Merge line-wrap splits where a line ends with a soft hyphen and the next starts lowercase
  const mergedLines: string[] = [];
  for (const line of allLines) {
    const prev = mergedLines[mergedLines.length - 1];
    if (
      prev &&
      /[a-z]-$/i.test(prev) &&
      /^[a-z]/.test(line) &&
      !BULLET_PREFIX_REGEX.test(line)
    ) {
      mergedLines[mergedLines.length - 1] = `${prev.slice(0, -1)}${line}`;
    } else {
      mergedLines.push(line);
    }
  }

  const rawLinks = Array.isArray(linksResult.links) ? linksResult.links.flat() : [];
  const uniqueLinks = Array.from(
    new Set(
      rawLinks
        .filter((l): l is string => typeof l === "string" && /^https?:\/\//i.test(l))
        .map((l) => l.trim())
    )
  );

  return {
    lines: mergedLines,
    rawText: mergedLines.join("\n"),
    links: uniqueLinks,
  };
}

type SectionKey =
  | "education"
  | "experience"
  | "internships"
  | "projects"
  | "achievements"
  | "skills"
  | "other";

function detectSectionHeader(line: string): SectionKey | null {
  const clean = line
    .trim()
    .toLowerCase()
    .replace(/^[^a-z]+/, "")
    .replace(/[:\-_|•]+$/, "")
    .trim();

  if (clean.length === 0 || clean.length > 48) return null;
  if (
    /^(education|educational qualifications?|academic background|academics|academic qualifications?|academic details|education & certifications?|education & coursework|scholastic background)$/.test(
      clean
    )
  ) {
    return "education";
  }
  if (/^(internships?|summer internships?|industrial training)$/.test(clean)) {
    return "internships";
  }
  if (/^(work experience|experience|professional experience|employment|career history)$/.test(clean)) {
    return "experience";
  }
  if (/^(projects?|academic projects?|personal projects?|key projects?|technical projects?)$/.test(clean)) {
    return "projects";
  }
  if (/^(achievements?|honors|awards|accomplishments|extracurriculars?|leadership|honors & awards)$/.test(clean)) {
    return "achievements";
  }
  if (/^(skills|technical skills|core competencies|tech stack|technologies|skills & tools)$/.test(clean)) {
    return "skills";
  }
  if (/^(summary|profile|objective|certifications?|publications?|interests?|coursework)$/.test(clean)) {
    return "other";
  }
  return null;
}

function splitSections(lines: string[]): Record<SectionKey, string[]> {
  const sections: Record<SectionKey, string[]> = {
    education: [],
    experience: [],
    internships: [],
    projects: [],
    achievements: [],
    skills: [],
    other: [],
  };

  let current: SectionKey = "other";
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const header = detectSectionHeader(line);
    if (header) {
      current = header;
      continue;
    }
    sections[current].push(line);
  }
  return sections;
}

function isCourseworkOrGradeLine(line: string): boolean {
  return /^(relevant\s+coursework|coursework|courses|cgpa|gpa|sgpa|percentage|grade|score|minor|activities)\b/i.test(
    line.trim()
  );
}

const INSTITUTION_INDICATOR_REGEX =
  /\b(IIT|NIT|IIIT|BITS|VIT|SRM|DTU|NSUT|IIEST|RVCE|PES|BMS|AIKTC|University|Institute|College|School|Campus|Vidyalaya|Mahavidyalaya|Academy|Polytechnic)\b/i;

const DEGREE_LINE_REGEX =
  /(?:B\.?\s*Tech|M\.?\s*Tech|B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*Sc|M\.?\s*Sc|B\.?\s*Com|M\.?\s*Com|B\.?\s*B\.?\s*A|M\.?\s*B\.?\s*A|BCA|MCA|MBA|Ph\.?\s*D|B\.?\s*Des|M\.?\s*Des|Bachelor(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?|Master(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?|Diploma(?:\s+in\s+[A-Za-z&\s]+)?|Higher\s+Secondary|Senior\s+Secondary)/i;

function isYearOrGradeOnlyLine(line: string): boolean {
  const stripped = line
    .replace(DATE_RANGE_REGEX, "")
    .replace(/\b(?:19|20)\d{2}\b/g, "")
    .replace(/\b(?:Expected|Graduating|Present|Current|Ongoing|May|Jun|June|Jul|July|Aug|August|Sep|Sept|September|Oct|October|Nov|November|Dec|December)\b/gi, "")
    .replace(/\b(?:CGPA|GPA|SGPA|Percentage|Score|Marks)\b[:\-/\s\d.]*/gi, "")
    .replace(/[|—–\-(),:/.\s\d%]/g, "")
    .trim();
  return stripped.length === 0;
}

export function extractEducationYearsAndStatus(text: string): {
  startYear: number | null;
  graduationYear: number | null;
  status: EducationStatus | null;
} {
  const currentYear = new Date().getFullYear();

  const ongoingRangeMatch = text.match(
    /\b((?:19|20)\d{2})\s*[-–—to]+\s*(Present|Current|Ongoing|Now)\b/i
  );
  if (ongoingRangeMatch) {
    return {
      startYear: Number.parseInt(ongoingRangeMatch[1], 10),
      graduationYear: null,
      status: "currently_studying",
    };
  }

  const rangeMatch = text.match(
    /(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+)?((?:19|20)\d{2})\s*[-–—to]+\s*(?:(?:Expected|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+)?((?:19|20)\d{2})\b/i
  );
  if (rangeMatch) {
    const start = Number.parseInt(rangeMatch[1], 10);
    const end = Number.parseInt(rangeMatch[2], 10);
    if (start <= end) {
      const explicitExpected = /\b(Expected|Pursuing|Currently)\b/i.test(text);
      return {
        startYear: start,
        graduationYear: end,
        status: explicitExpected || end >= currentYear ? "currently_studying" : "graduated",
      };
    }
  }

  const expectedSingleMatch = text.match(
    /\b(?:Expected|Graduating|Class\s+of)\s*(?:Graduation)?\s*[:\-]?\s*(?:(?:May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Dec(?:ember)?)\s+)?((?:19|20)\d{2})\b/i
  );
  if (expectedSingleMatch) {
    const grad = Number.parseInt(expectedSingleMatch[1], 10);
    return {
      startYear: null,
      graduationYear: grad,
      status: grad >= currentYear ? "currently_studying" : "graduated",
    };
  }

  const allYears = Array.from(text.matchAll(/\b((?:19|20)\d{2})\b/g)).map((m) =>
    Number.parseInt(m[1], 10)
  );
  if (allYears.length >= 2) {
    const start = Math.min(...allYears);
    const end = Math.max(...allYears);
    return {
      startYear: start,
      graduationYear: end,
      status: end >= currentYear ? "currently_studying" : "graduated",
    };
  }
  if (allYears.length === 1) {
    const single = allYears[0];
    return {
      startYear: null,
      graduationYear: single,
      status: single >= currentYear ? "currently_studying" : "graduated",
    };
  }

  return { startYear: null, graduationYear: null, status: null };
}

function stripDatesAndGrades(val: string): string {
  return val
    .replace(DATE_RANGE_REGEX, "")
    .replace(/\b(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+)?(?:19|20)\d{2}\b/gi, "")
    .replace(/\b(?:Expected|Graduating|Present|Current|Ongoing)\b/gi, "")
    .replace(/\b(?:CGPA|GPA|SGPA)\s*[:\-]?\s*[\d.]+(?:\s*\/\s*[\d.]+)?/gi, "")
    .replace(/\b\d{1,2}(?:\.\d{1,2})?\s*(?:CGPA|GPA|SGPA|%)\b/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/^[\s|—–,\-:]+/, "")
    .replace(/[\s|—–,\-:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractDegreeAndField(rawDegree: string): {
  degree: string;
  fieldOfStudy: string | null;
} {
  const cleaned = stripDatesAndGrades(rawDegree);
  if (!cleaned) return { degree: "", fieldOfStudy: null };

  // Pattern 1: "Bachelor of Engineering — Computer Engineering" or "B.Tech - Computer Science"
  const dashSplit = cleaned.split(/\s*(?:—|–|\||\/|\s+-\s+)\s*/);
  if (dashSplit.length >= 2) {
    const degCandidate = dashSplit[0].trim();
    const fieldCandidate = dashSplit.slice(1).join(" - ").trim();
    if (DEGREE_LINE_REGEX.test(degCandidate) && fieldCandidate.length >= 2) {
      return {
        degree: sanitizeText(degCandidate, 150),
        fieldOfStudy: sanitizeText(fieldCandidate, 150),
      };
    }
  }

  // Pattern 2: "Bachelor of Engineering in Computer Engineering" or "B.Tech in AI & DS"
  const inMatch = cleaned.match(
    /^((?:B\.?\s*Tech|M\.?\s*Tech|B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*Sc|M\.?\s*Sc|B\.?\s*Com|M\.?\s*Com|B\.?\s*Des|M\.?\s*Des|Bachelor(?:'s)?\s+of\s+[A-Za-z&]+|Master(?:'s)?\s+of\s+[A-Za-z&]+|BCA|MCA|MBA|Ph\.?\s*D|Diploma))\s+(?:in|of)\s+(.+)$/i
  );
  if (inMatch) {
    return {
      degree: sanitizeText(inMatch[1], 150),
      fieldOfStudy: sanitizeText(inMatch[2], 150),
    };
  }

  // Pattern 3: "B.E. (Computer Engineering)" or "B.Tech (CSE)"
  const parenMatch = cleaned.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && DEGREE_LINE_REGEX.test(parenMatch[1])) {
    return {
      degree: sanitizeText(parenMatch[1], 150),
      fieldOfStudy: sanitizeText(parenMatch[2], 150),
    };
  }

  // Pattern 4: "B.Tech Computer Science & Engineering"
  const spaceMatch = cleaned.match(
    /^((?:B\.?\s*Tech|M\.?\s*Tech|B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*Sc|M\.?\s*Sc|B\.?\s*Des|Bachelor\s+of\s+(?:Engineering|Technology|Science|Arts|Commerce|Design)|Master\s+of\s+(?:Engineering|Technology|Science|Business\s+Administration)|BCA|MCA|MBA))\s+([A-Za-z&.,\s]{3,})$/i
  );
  if (spaceMatch) {
    return {
      degree: sanitizeText(spaceMatch[1], 150),
      fieldOfStudy: sanitizeText(spaceMatch[2], 150),
    };
  }

  const degMatch = cleaned.match(DEGREE_LINE_REGEX);
  return {
    degree: sanitizeText(cleaned || (degMatch ? degMatch[0] : "Degree"), 150),
    fieldOfStudy: null,
  };
}

function extractAcademicInfoFromWindow(lines: string[]): string | null {
  const details: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const cgpaMatch = trimmed.match(
      /(?:(?:CGPA|GPA|SGPA)\s*[:\-]?\s*[\d.]+(?:\s*\/\s*[\d.]+)?|\b\d{1,2}(?:\.\d{1,2})?\s*(?:CGPA|GPA|SGPA|%))/i
    );
    if (cgpaMatch) {
      details.push(cgpaMatch[0].trim());
    }

    if (/^(?:relevant\s+coursework|coursework|courses)\s*[:\-]/i.test(trimmed)) {
      details.push(trimmed);
    }
  }
  const unique = Array.from(new Set(details));
  return unique.length > 0 ? sanitizeText(unique.join(" · "), 300) : null;
}

export function parseEducation(lines: string[]): IEducationEntry[] {
  const entries: IEducationEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || isCourseworkOrGradeLine(line) || isYearOrGradeOnlyLine(line)) continue;

    const hasInstitution = INSTITUTION_INDICATOR_REGEX.test(line);
    const hasDegree = DEGREE_LINE_REGEX.test(line);

    if (!hasInstitution && !hasDegree) continue;

    const prev = i > 0 ? lines[i - 1].trim() : "";
    const next = i + 1 < lines.length ? lines[i + 1].trim() : "";
    const third = i + 2 < lines.length ? lines[i + 2].trim() : "";
    const fourth = i + 3 < lines.length ? lines[i + 3].trim() : "";

    let collegeRaw = "";
    let degreeRaw = "";
    const windowLines: string[] = [line];

    if (hasInstitution && hasDegree) {
      const split = line.split(/\s*[|—–]\s*|\s+-\s+/);
      const colPart = split.find((p) => INSTITUTION_INDICATOR_REGEX.test(p)) ?? "";
      const degPart = split.find((p) => DEGREE_LINE_REGEX.test(p)) ?? "";
      if (colPart && degPart && colPart !== degPart) {
        collegeRaw = colPart;
        degreeRaw = degPart;
      } else {
        // Degree line itself mentions "Technology"/"Engineering" or college line contains degree phrase
        degreeRaw = line;
        if (next && INSTITUTION_INDICATOR_REGEX.test(next) && !DEGREE_LINE_REGEX.test(next)) {
          collegeRaw = next;
          windowLines.push(next);
          i += 1;
        } else if (colPart) {
          collegeRaw = colPart;
        }
      }
    } else if (hasInstitution) {
      collegeRaw = line;
      if (next && DEGREE_LINE_REGEX.test(next)) {
        degreeRaw = next;
        windowLines.push(next);
        i += 1;
      } else if (prev && DEGREE_LINE_REGEX.test(prev) && !INSTITUTION_INDICATOR_REGEX.test(prev)) {
        degreeRaw = prev;
        windowLines.unshift(prev);
      }
    } else if (hasDegree) {
      degreeRaw = line;
      if (next && INSTITUTION_INDICATOR_REGEX.test(next)) {
        collegeRaw = next;
        windowLines.push(next);
        i += 1;
      } else if (prev && INSTITUTION_INDICATOR_REGEX.test(prev)) {
        collegeRaw = prev;
        windowLines.unshift(prev);
      }
    }

    // Consume trailing date-only, CGPA, or coursework lines belonging to this entry
    for (const trailing of [next, third, fourth]) {
      if (!trailing || windowLines.includes(trailing)) continue;
      if (isYearOrGradeOnlyLine(trailing) || isCourseworkOrGradeLine(trailing)) {
        windowLines.push(trailing);
      } else if (
        INSTITUTION_INDICATOR_REGEX.test(trailing) ||
        DEGREE_LINE_REGEX.test(trailing)
      ) {
        break;
      }
    }

    const college = sanitizeText(stripDatesAndGrades(collegeRaw), 200);
    const { degree, fieldOfStudy } = extractDegreeAndField(degreeRaw);
    const contextText = windowLines.join(" ");
    const { startYear, graduationYear, status } = extractEducationYearsAndStatus(contextText);
    const academicInfo = extractAcademicInfoFromWindow(windowLines);

    if (college || degree) {
      const normalizedCollege = college || "University / College (verify from resume)";
      const exists = entries.some(
        (e) =>
          e.college.toLowerCase() === normalizedCollege.toLowerCase() &&
          e.degree.toLowerCase() === (degree || "Degree").toLowerCase()
      );
      if (!exists && (college || !isCourseworkOrGradeLine(degree))) {
        entries.push({
          college: normalizedCollege,
          degree: degree || "Degree",
          fieldOfStudy,
          startYear,
          graduationYear,
          status,
          academicInfo,
        });
      }
    }

    if (entries.length >= 4) break;
  }

  return entries;
}

function isLikelyHeaderDateOrRoleLine(line: string): boolean {
  if (BULLET_PREFIX_REGEX.test(line)) return false;
  if (line.length > 130) return false;
  if (DATE_RANGE_REGEX.test(line)) return true;
  if (ROLE_KEYWORDS.test(line) && (/[|—–@]/.test(line) || /\s+-\s+/.test(line))) return true;
  return false;
}

function splitRoleAndCompany(headerLine: string): {
  role: string;
  company: string;
  duration: string | null;
} {
  const dateMatch = headerLine.match(DATE_RANGE_REGEX);
  const duration = dateMatch ? sanitizeText(dateMatch[0], 80) : null;

  const withoutDate = headerLine
    .replace(DATE_RANGE_REGEX, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*[|—–,-]+\s*$/, "")
    .trim();

  const parts = withoutDate
    .split(/\s*[|—–@]\s*|\s+-\s+|\s+at\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const firstIsRole = ROLE_KEYWORDS.test(parts[0]);
    const secondIsRole = ROLE_KEYWORDS.test(parts[1]);

    if (firstIsRole && !secondIsRole) {
      return {
        role: sanitizeText(parts[0], 150),
        company: sanitizeText(parts[1], 150),
        duration,
      };
    }
    if (secondIsRole && !firstIsRole) {
      return {
        role: sanitizeText(parts[1], 150),
        company: sanitizeText(parts[0], 150),
        duration,
      };
    }
    return {
      role: sanitizeText(parts[0], 150),
      company: sanitizeText(parts[1], 150),
      duration,
    };
  }

  return {
    role: sanitizeText(withoutDate || headerLine, 150),
    company: "",
    duration,
  };
}

function parseExperienceBlock(lines: string[]): IExperienceEntry[] {
  const entries: IExperienceEntry[] = [];
  let current: IExperienceEntry | null = null;
  const currentBullets: string[] = [];

  const flushCurrent = () => {
    if (!current) return;
    current.description = sanitizeText(currentBullets.join("\n"), 1200) || null;
    if (!current.company) {
      current.company = "Company (verify from resume)";
    }
    entries.push(current);
    current = null;
    currentBullets.length = 0;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isBullet = BULLET_PREFIX_REGEX.test(line);

    if (!isBullet && isLikelyHeaderDateOrRoleLine(line)) {
      flushCurrent();
      const parsedHeader = splitRoleAndCompany(line);

      // Handle 2-line LaTeX headers: e.g. Line 1 = "Wedd.ai | Bengaluru", Line 2 = "Full Stack Developer Intern | July 2026 - Oct 2026"
      if (
        !parsedHeader.company &&
        i + 1 < lines.length &&
        !BULLET_PREFIX_REGEX.test(lines[i + 1]) &&
        lines[i + 1].length < 110 &&
        (ROLE_KEYWORDS.test(lines[i + 1]) || DATE_RANGE_REGEX.test(lines[i + 1]))
      ) {
        const nextParsed = splitRoleAndCompany(lines[i + 1]);
        current = {
          company: parsedHeader.role,
          role: nextParsed.role || parsedHeader.role,
          duration: nextParsed.duration ?? parsedHeader.duration,
          description: null,
        };
        i += 1;
      } else {
        current = {
          company: parsedHeader.company,
          role: parsedHeader.role,
          duration: parsedHeader.duration,
          description: null,
        };
      }
      if (entries.length >= 6) break;
      continue;
    }

    if (current) {
      const cleaned = sanitizeText(line.replace(BULLET_PREFIX_REGEX, ""), 500);
      if (!cleaned) continue;

      if (isBullet || currentBullets.length === 0) {
        currentBullets.push(`• ${cleaned}`);
      } else {
        // Wrapped continuation of the previous bullet
        const lastIdx = currentBullets.length - 1;
        currentBullets[lastIdx] = `${currentBullets[lastIdx]} ${cleaned}`;
      }
    }
  }

  if (entries.length < 6) {
    flushCurrent();
  }

  return entries;
}

function isTechStackLine(line: string): boolean {
  if (BULLET_PREFIX_REGEX.test(line)) return false;
  if (/^(tech\s*stack|technologies|stack|tools|built\s+with)\s*:/i.test(line)) return true;

  const commaParts = line.split(",").map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 3) {
    const matched = extractSkillsFromText(line);
    // If >= 2 known skills or high comma density without trailing period -> tech stack line
    if (matched.length >= 2 || (!/\.$/.test(line) && commaParts.every((p) => p.length <= 28))) {
      return true;
    }
  }
  return false;
}

function isLikelyProjectTitleLine(line: string, prevDescriptionLine: string | undefined): boolean {
  if (BULLET_PREFIX_REGEX.test(line)) return false;
  if (isTechStackLine(line)) return false;
  if (line.length < 3 || line.length > 105) return false;

  // Lowercase start is almost always a wrapped bullet continuation (e.g. "via interactive Leaflet heatmaps")
  if (/^[a-z]/.test(line)) return false;

  // Strong project title indicators
  if (
    /[|—–]/.test(line) ||
    /\s-\s/.test(line) ||
    /\b(github|live|demo|repo|vercel|link)\b/i.test(line) ||
    DATE_RANGE_REGEX.test(line) ||
    /https?:\/\//i.test(line)
  ) {
    return true;
  }

  // Short capitalized phrase ONLY if previous description ended cleanly with sentence punctuation
  const prevEndedSentence = !prevDescriptionLine || /[.!?)]$/.test(prevDescriptionLine.trim());
  const wordCount = line.split(/\s+/).length;
  if (prevEndedSentence && wordCount <= 8 && !/[.,;]$/.test(line)) {
    return true;
  }

  return false;
}

function parseProjects(lines: string[], embeddedLinks: string[]): IProjectEntry[] {
  const projects: IProjectEntry[] = [];
  let current: IProjectEntry | null = null;
  let currentBullets: string[] = [];

  const flush = () => {
    if (!current) return;
    current.description = sanitizeText(currentBullets.join("\n"), 1200) || current.title;
    current.technologies = sanitizeStringList(current.technologies, 20, 60);
    projects.push(current);
    current = null;
    currentBullets = [];
  };

  for (const line of lines) {
    const isBullet = BULLET_PREFIX_REGEX.test(line);
    const lastBullet = currentBullets[currentBullets.length - 1];

    if (current && isTechStackLine(line)) {
      const stripped = line.replace(/^(tech\s*stack|technologies|stack|tools|built\s+with)\s*:\s*/i, "");
      const fromComma = stripped
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 40);
      const fromDict = extractSkillsFromText(stripped);
      current.technologies = sanitizeStringList(
        [...current.technologies, ...fromDict, ...fromComma],
        20,
        50
      );
      continue;
    }

    if (!isBullet && isLikelyProjectTitleLine(line, lastBullet)) {
      flush();
      const urlMatch = line.match(/https?:\/\/[^\s)]+/i);
      const cleanTitle = sanitizeText(
        line
          .replace(/https?:\/\/[^\s)]+/gi, "")
          .replace(DATE_RANGE_REGEX, "")
          .replace(/\s*[|—–-]\s*(?:GitHub|Live|Demo|Repo|Link)\b/gi, "")
          .replace(/\s*[|—–-]+\s*$/, ""),
        140
      );

      // Try matching an embedded PDF link to the project title words
      let matchedUrl = urlMatch ? sanitizeHttpUrl(urlMatch[0]) : null;
      if (!matchedUrl && cleanTitle) {
        const titleToken = cleanTitle.split(/[\s\-–—|:]+/)[0]?.toLowerCase();
        if (titleToken && titleToken.length >= 3) {
          const foundLink = embeddedLinks.find(
            (l) => !l.includes("linkedin.com") && l.toLowerCase().includes(titleToken)
          );
          if (foundLink) matchedUrl = sanitizeHttpUrl(foundLink);
        }
      }

      current = {
        title: cleanTitle || "Project",
        description: "",
        technologies: extractSkillsFromText(line),
        url: matchedUrl,
      };
      if (projects.length >= 6) break;
      continue;
    }

    if (current) {
      const cleaned = sanitizeText(line.replace(BULLET_PREFIX_REGEX, ""), 500);
      if (!cleaned) continue;

      if (isBullet || currentBullets.length === 0) {
        currentBullets.push(`• ${cleaned}`);
      } else {
        const lastIdx = currentBullets.length - 1;
        currentBullets[lastIdx] = `${currentBullets[lastIdx]} ${cleaned}`;
      }
      current.technologies = sanitizeStringList(
        [...current.technologies, ...extractSkillsFromText(cleaned)],
        20,
        50
      );
    }
  }

  if (projects.length < 6) {
    flush();
  }

  return projects;
}

function parseAchievements(lines: string[]): string[] {
  const merged: string[] = [];
  for (const line of lines) {
    const isBullet = BULLET_PREFIX_REGEX.test(line);
    const cleaned = sanitizeText(line.replace(BULLET_PREFIX_REGEX, ""), 280);
    if (!cleaned) continue;
    if (!isBullet && merged.length > 0 && (/^[a-z]/.test(cleaned) || !/[.!?]$/.test(merged[merged.length - 1]))) {
      merged[merged.length - 1] = sanitizeText(`${merged[merged.length - 1]} ${cleaned}`, 280);
    } else if (cleaned.length > 8) {
      merged.push(cleaned);
    }
  }
  return merged.slice(0, 8);
}

const aiEducationItemSchema = z.object({
  college: z.string().trim().min(2).max(200),
  degree: z.string().trim().min(1).max(150),
  fieldOfStudy: z.string().trim().max(150).nullable().optional(),
  startYear: z.number().int().min(1950).max(2040).nullable().optional(),
  graduationYear: z.number().int().min(1950).max(2040).nullable().optional(),
  status: z.enum(["currently_studying", "graduated"]).nullable().optional(),
  academicInfo: z.string().trim().max(300).nullable().optional(),
});

const aiEducationPayloadSchema = z.object({
  education: z.array(aiEducationItemSchema).max(4),
});

async function extractEducationWithGroq(
  excerpt: string,
  fullRawText: string
): Promise<IEducationEntry[]> {
  const apiKey = getEnv().GROQ_API_KEY;
  if (!apiKey || excerpt.trim().length < 15) return [];

  const models = Array.from(
    new Set([getGroqModel(), "openai/gpt-oss-120b", "qwen/qwen3.8-27b"])
  );

  const systemPrompt = [
    "Extract ONLY education records literally present in the candidate resume excerpt.",
    "STRICT GROUNDING: Never guess or fabricate missing fields. Leave fieldOfStudy, startYear, graduationYear, status, or academicInfo as null if not stated.",
    "startYear and graduationYear MUST be 4-digit integers (e.g. 2023, 2027) or null—never strings or timestamps.",
    'status must be "currently_studying", "graduated", or null.',
    'Return ONLY valid JSON: { "education": [{ "college": string, "degree": string, "fieldOfStudy": string | null, "startYear": number | null, "graduationYear": number | null, "status": "currently_studying" | "graduated" | null, "academicInfo": string | null }] }.',
  ].join("\n");

  const normalizedCorpus = fullRawText.toLowerCase();

  for (const model of models) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 800,
          ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: excerpt.slice(0, 2500) },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) continue;

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) continue;

      const cleaned = rawContent
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      const parsedJson = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as unknown;
      const validated = aiEducationPayloadSchema.safeParse(parsedJson);
      if (!validated.success) continue;

      const grounded: IEducationEntry[] = [];
      for (const item of validated.data.education) {
        // Verify institution words and years actually exist in raw resume text
        const collegeKeywords = item.college
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        const collegeGrounded =
          collegeKeywords.length === 0 ||
          collegeKeywords.some((w) => normalizedCorpus.includes(w));
        if (!collegeGrounded) continue;

        const startYear =
          item.startYear != null && normalizedCorpus.includes(String(item.startYear))
            ? item.startYear
            : null;
        const graduationYear =
          item.graduationYear != null && normalizedCorpus.includes(String(item.graduationYear))
            ? item.graduationYear
            : null;

        grounded.push({
          college: sanitizeText(item.college, 200),
          degree: sanitizeText(item.degree, 150),
          fieldOfStudy: item.fieldOfStudy ? sanitizeText(item.fieldOfStudy, 150) : null,
          startYear,
          graduationYear:
            startYear != null && graduationYear != null && startYear > graduationYear
              ? null
              : graduationYear,
          status: item.status ?? null,
          academicInfo: item.academicInfo ? sanitizeText(item.academicInfo, 300) : null,
        });
      }

      if (grounded.length > 0) return grounded;
    } catch {
      // Fallback safely to deterministic parser output
    }
  }

  return [];
}

/**
 * Validates a PDF buffer and extracts structured candidate details strictly from
 * the visual layout and links present in the uploaded PDF without fabricating any fields.
 */
export async function parseResumePdf(buffer: Buffer): Promise<ParsedResumeResult> {
  if (buffer.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.byteLength > MAX_RESUME_BYTES) {
    throw new Error("Resume file exceeds the 5 MB limit.");
  }
  const header = buffer.subarray(0, 5).toString("ascii");
  if (header !== "%PDF-") {
    throw new Error("Invalid file format. Please upload a valid PDF file.");
  }

  const { lines, rawText, links } = await extractVisualLinesAndLinks(buffer);

  const warnings: string[] = [];
  if (rawText.trim().length < 40) {
    warnings.push(
      "Very little selectable text was found in this PDF (it may be a scanned image). Please fill or verify your profile fields manually."
    );
  }

  // Contact info from text or embedded PDF hyperlinks
  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const linkedinMatch =
    rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i)?.[0] ??
    links.find((l) => /linkedin\.com\/in\//i.test(l)) ??
    null;
  const githubMatch =
    rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+(?![\/\w-])/i)?.[0] ??
    links.find((l) => /^https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+\/?$/i.test(l)) ??
    null;

  let detectedCity: string | null = null;
  for (const city of INDIAN_CITIES) {
    const cityRegex = new RegExp(`\\b${escapeRegex(city)}\\b`, "i");
    if (cityRegex.test(rawText.slice(0, 900))) {
      detectedCity = city === "Bangalore" ? "Bengaluru" : city;
      break;
    }
  }

  let inferredName: string | null = null;
  for (const line of lines.slice(0, 5)) {
    const cleanCandidate = line.split(/\s{2,}|\|/)[0]?.trim() || "";
    if (
      cleanCandidate.length >= 3 &&
      cleanCandidate.length <= 60 &&
      !cleanCandidate.includes("@") &&
      !cleanCandidate.includes("http") &&
      !/\d{4,}/.test(cleanCandidate) &&
      /^[A-Za-z.\s'-]+$/.test(cleanCandidate)
    ) {
      inferredName = cleanCandidate;
      break;
    }
  }

  const sections = splitSections(lines);
  const skills = extractSkillsFromText(rawText);
  let education = parseEducation(sections.education.length > 0 ? sections.education : lines);

  const needsAiEducationHelp =
    education.length === 0 ||
    education.some((e) => !e.fieldOfStudy || e.startYear == null || e.graduationYear == null);

  if (needsAiEducationHelp && getEnv().GROQ_API_KEY) {
    const excerpt =
      sections.education.length > 0 ? sections.education.join("\n") : rawText.slice(0, 2500);
    const aiEducation = await extractEducationWithGroq(excerpt, rawText);
    if (aiEducation.length > 0) {
      if (education.length === 0) {
        education = aiEducation;
      } else {
        education = education.map((det, idx) => {
          const match =
            aiEducation.find(
              (ai) =>
                ai.college.toLowerCase().includes(det.college.toLowerCase().slice(0, 8)) ||
                det.college.toLowerCase().includes(ai.college.toLowerCase().slice(0, 8))
            ) ?? aiEducation[idx];
          if (!match) return det;
          return {
            college: det.college || match.college,
            degree: det.degree || match.degree,
            fieldOfStudy: det.fieldOfStudy ?? match.fieldOfStudy ?? null,
            startYear: det.startYear ?? match.startYear ?? null,
            graduationYear: det.graduationYear ?? match.graduationYear ?? null,
            status: det.status ?? match.status ?? null,
            academicInfo: det.academicInfo ?? match.academicInfo ?? null,
          };
        });
      }
    }
  }

  const parsedInternshipsSection = parseExperienceBlock(sections.internships);
  const parsedExperienceSection = parseExperienceBlock(sections.experience);

  // Automatically route Intern/Trainee roles from EXPERIENCE section into internships
  const internships: IExperienceEntry[] = [...parsedInternshipsSection];
  const experience: IExperienceEntry[] = [];
  for (const item of parsedExperienceSection) {
    if (/\b(intern|trainee|apprentice)\b/i.test(item.role)) {
      internships.push(item);
    } else {
      experience.push(item);
    }
  }

  const projects = parseProjects(sections.projects, links);
  const achievements = parseAchievements(sections.achievements);

  if (skills.length === 0) {
    warnings.push("No standard technical or functional skill keywords were detected automatically.");
  }
  if (education.length === 0) {
    warnings.push("Education details could not be confidently matched; please add your college and degree.");
  }

  return {
    fullName: inferredName,
    email: emailMatch ? emailMatch[0].toLowerCase() : null,
    location: detectedCity,
    linkedinUrl: linkedinMatch ? sanitizeHttpUrl(linkedinMatch) : null,
    portfolioUrl: githubMatch ? sanitizeHttpUrl(githubMatch) : null,
    skills,
    education,
    internships,
    experience,
    projects,
    achievements,
    rawTextPreview: sanitizeText(rawText, 4000),
    warnings,
  };
}
