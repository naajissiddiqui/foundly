import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import { seedStartupsAndFounders } from "@/scripts/seed";
import { Startup } from "@/models/Startup";
import { Founder } from "@/models/Founder";
import { User } from "@/models/User";
import { CandidateProfile } from "@/models/CandidateProfile";
import { SavedStartup } from "@/models/SavedStartup";
import { EmailDraft } from "@/models/EmailDraft";
import { OutreachActivity } from "@/models/OutreachActivity";
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from "@/lib/auth";
import { calculateProfileCompletion } from "@/lib/profile-completion";
import { calculateStartupMatch } from "@/lib/matching";
import { parseResumePdf } from "@/lib/resume-parser";
import {
  parseYearInput,
  toEducationPayload,
  validateEducationRow,
} from "@/lib/education-helpers";
import { educationEntrySchema } from "@/lib/validators";
import { generateOutreachEmail } from "@/lib/email-generator";
import { FIXED_TEST_RECIPIENT, sendSafeTestEmail } from "@/lib/mailer";
import * as authModule from "@/lib/auth";
import { GET as profileGet, PUT as profilePut } from "@/app/api/profile/route";
import { POST as sendEmailPost } from "@/app/api/emails/send/route";
import { POST as testSendAliasPost } from "@/app/api/emails/test-send/route";

let mongod: MongoMemoryServer;

function buildSamplePdfBuffer(lines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    for (const line of lines) {
      doc.text(line);
    }
    doc.end();
  });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  process.env.SESSION_SECRET = "test-session-secret-key-at-least-32-chars";
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

describe("Foundly end-to-end workflow", () => {
  it("seeds real Indian startups and founders idempotently with provenance", async () => {
    const first = await seedStartupsAndFounders();
    const second = await seedStartupsAndFounders();

    expect(first.startupsUpserted).toBeGreaterThanOrEqual(25);
    expect(first.foundersUpserted).toBeGreaterThanOrEqual(40);
    expect(second.startupsUpserted).toBe(first.startupsUpserted);

    const startupCount = await Startup.countDocuments();
    const founderCount = await Founder.countDocuments();
    expect(startupCount).toBe(30);
    expect(founderCount).toBe(59);

    const sarvam = await Startup.findOne({ slug: "sarvam-ai" }).lean();
    expect(sarvam).toBeTruthy();
    expect(sarvam?.sourceUrls.length).toBeGreaterThan(0);

    const sarvamFounders = await Founder.find({ startupId: sarvam?._id }).lean();
    expect(sarvamFounders.length).toBe(2);
    expect(
      sarvamFounders.some(
        (f) =>
          f.emails?.includes("vivek@sarvam.ai") &&
          f.emails?.includes("vivek.raghavan68@gmail.com")
      )
    ).toBe(true);
    expect(sarvamFounders.some((f) => f.emails?.includes("pratyush@sarvam.ai"))).toBe(true);

    const whatfix = await Startup.findOne({ slug: "whatfix" }).lean();
    expect(whatfix).toBeNull();

    const solinas = await Startup.findOne({ slug: "solinas-integrity" }).lean();
    expect(solinas).toBeTruthy();
    const solinasFounders = await Founder.find({ startupId: solinas?._id }).lean();
    expect(solinasFounders.length).toBe(2);
    expect(solinasFounders.some((f) => f.emails?.includes("divanshu@solinas.in"))).toBe(true);
    expect(solinasFounders.some((f) => f.emails?.includes("moninak@solinas.in"))).toBe(true);

    const qure = await Startup.findOne({ slug: "qure-ai" }).lean();
    const qureFounders = await Founder.find({ startupId: qure?._id }).lean();
    const pooja = qureFounders.find((f) => f.fullName === "Pooja Rao");
    expect(pooja).toBeTruthy();
    expect(pooja?.emails ?? []).toHaveLength(0);
    expect(pooja?.publicEmail).toBeNull();

    const signoz = await Startup.findOne({ slug: "signoz" }).lean();
    const signozFounders = await Founder.find({ startupId: signoz?._id }).lean();
    expect(
      signozFounders.some(
        (f) => f.emails?.includes("pranay@signoz.io") && f.publicEmail === "pranay@signoz.io"
      )
    ).toBe(true);
  });

  it("handles secure user registration, password hashing, and JWT session verification", async () => {
    const passwordHash = await hashPassword("StrongPass123!");
    expect(passwordHash).not.toBe("StrongPass123!");

    const user = await User.create({
      name: "Aarav Sharma",
      email: "aarav@example.com",
      passwordHash,
      role: "candidate",
    });

    expect(await verifyPassword("StrongPass123!", user.passwordHash)).toBe(true);
    expect(await verifyPassword("WrongPass", user.passwordHash)).toBe(false);

    const token = await signSessionToken({
      userId: String(user._id),
      email: user.email,
      name: user.name,
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.email).toBe("aarav@example.com");
    expect(decoded?.userId).toBe(String(user._id));
  });

  it("parses a PDF resume without fabricating fields and rejects invalid files", async () => {
    await expect(parseResumePdf(Buffer.from("not a pdf"))).rejects.toThrow(/Invalid file format/i);
    await expect(parseResumePdf(Buffer.alloc(0))).rejects.toThrow(/empty/i);

    const pdfBuf = await buildSamplePdfBuffer([
      "Aarav Sharma",
      "aarav@example.com | Bengaluru",
      "https://linkedin.com/in/aarav-sharma",
      "https://github.com/aarav-sharma",
      "EDUCATION",
      "IIT Madras - B.Tech in Computer Science (2026)",
      "SKILLS",
      "TypeScript, React, Next.js, Node.js, Python, Docker, PostgreSQL",
      "PROJECTS",
      "TelemetryTrace",
      "- Built distributed tracing visualizer using TypeScript, React, and ClickHouse.",
    ]);

    const parsed = await parseResumePdf(pdfBuf);
    expect(parsed.email).toBe("aarav@example.com");
    expect(parsed.location).toBe("Bengaluru");
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["TypeScript", "React", "Next.js", "Python", "Docker", "PostgreSQL"])
    );
    expect(parsed.education.length).toBeGreaterThan(0);
    expect(parsed.projects.length).toBeGreaterThan(0);
  });

  it("accurately parses real-world LaTeX/en-dash resume layouts, grad year ranges, tech lines, and wrapped bullets", async () => {
    const complexPdf = await buildSamplePdfBuffer([
      "Aarav Sharma",
      "aarav@example.com | Bengaluru",
      "EDUCATION",
      "RV College of Engineering",
      "Bachelor of Engineering in Computer Science   2023 \u2013 2027",
      "Relevant Coursework: DBMS, Operating system",
      "EXPERIENCE",
      "Full Stack Developer Intern \u2013 Wedd.ai   July 2026 \u2013 October 2026",
      "\u2022 Built end-to-end payment system with sub-300ms API response times and idem-",
      "potent webhook handling.",
      "Flutter Developer Intern \u2013 Printila Services Private Limited   May 2026 \u2013 July 2026",
      "\u2022 Shipped 8+ Flutter features for commercial printing work- flows.",
      "PROJECTS",
      "SafeSync - Smart Tourist Safety System - GitHub",
      "React, Node.js, Express, Solidity, Hardhat, ethers.js, MetaMask, Leaflet",
      "\u2022 Built a blockchain-based tourist safety platform; visualized risk zones",
      "via interactive Leaflet heatmaps.",
    ]);

    const parsed = await parseResumePdf(complexPdf);

    // Education: real college name, field of study, startYear 2023, graduationYear 2027, academicInfo
    expect(parsed.education).toHaveLength(1);
    expect(parsed.education[0].college).toBe("RV College of Engineering");
    expect(parsed.education[0].degree).toBe("Bachelor of Engineering");
    expect(parsed.education[0].fieldOfStudy).toBe("Computer Science");
    expect(parsed.education[0].startYear).toBe(2023);
    expect(parsed.education[0].graduationYear).toBe(2027);
    expect(parsed.education[0].status).toBe("currently_studying");
    expect(parsed.education[0].academicInfo).toContain("DBMS");

    // 3-line Campus layout without Institute/College keyword: Bachelor of Engineering — Computer Engineering / Campus / 2023–2027
    const campusPdf = await buildSamplePdfBuffer([
      "Naajis Siddiqui",
      "naajis@example.com | Mumbai",
      "EDUCATION",
      "Bachelor of Engineering — Computer Engineering",
      "Anjuman-I-Islam's Kalsekar Technical Campus",
      "2023–2027",
      "9.87 CGPA",
    ]);
    const campusParsed = await parseResumePdf(campusPdf);
    expect(campusParsed.education).toHaveLength(1);
    expect(campusParsed.education[0].college).toBe("Anjuman-I-Islam's Kalsekar Technical Campus");
    expect(campusParsed.education[0].degree).toBe("Bachelor of Engineering");
    expect(campusParsed.education[0].fieldOfStudy).toBe("Computer Engineering");
    expect(campusParsed.education[0].startYear).toBe(2023);
    expect(campusParsed.education[0].graduationYear).toBe(2027);
    expect(campusParsed.education[0].status).toBe("currently_studying");
    expect(campusParsed.education[0].academicInfo).toContain("9.87 CGPA");

    // Graduation year input/validation: 2027 stays 2027 (never converts to 1985), invalid values rejected
    expect(parseYearInput("2027")).toEqual({ value: 2027, error: null });
    expect(parseYearInput("20")).toEqual({
      value: null,
      error: "Enter a valid 4-digit year (e.g. 2027).",
    });
    expect(
      validateEducationRow({
        college: "AIKTC",
        degree: "Bachelor of Engineering",
        fieldOfStudy: "Computer Engineering",
        startYearText: "2028",
        graduationYearText: "2027",
        status: "currently_studying",
        academicInfo: "",
      }).rangeError
    ).toBe("Start year cannot be later than graduation year.");

    const validEduRow = toEducationPayload({
      college: "Anjuman-I-Islam's Kalsekar Technical Campus",
      degree: "Bachelor of Engineering",
      fieldOfStudy: "Computer Engineering",
      startYearText: "2023",
      graduationYearText: "2027",
      status: "currently_studying",
      academicInfo: "9.87 CGPA",
    });
    expect(validEduRow.graduationYear).toBe(2027);
    expect(educationEntrySchema.safeParse(validEduRow).success).toBe(true);
    expect(
      educationEntrySchema.safeParse({
        college: "AIKTC",
        degree: "B.E.",
        startYear: 2028,
        graduationYear: 2027,
      }).success
    ).toBe(false);

    // Save & fetch round-trip persistence via /api/profile
    const authUser = await User.findOne({ email: "aarav@example.com" }).lean();
    const profileSessionSpy = vi.spyOn(authModule, "getSessionUser").mockResolvedValue({
      userId: String(authUser!._id),
      email: authUser!.email,
      name: authUser!.name,
    });
    const saveRes = await profilePut(
      new Request("http://localhost:3000/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          education: [validEduRow],
          skills: ["TypeScript", "React"],
        }),
      })
    );
    expect(saveRes.status).toBe(200);
    const getRes = await profileGet();
    const getJson = (await getRes.json()) as { profile: { education: Array<{ graduationYear: number; startYear: number; fieldOfStudy: string }> } };
    expect(getJson.profile.education[0].startYear).toBe(2023);
    expect(getJson.profile.education[0].graduationYear).toBe(2027);
    expect(getJson.profile.education[0].fieldOfStudy).toBe("Computer Engineering");
    profileSessionSpy.mockRestore();

    // Experience -> Internships routed properly, role & company cleanly split on en-dash
    expect(parsed.internships).toHaveLength(2);
    expect(parsed.internships[0].role).toBe("Full Stack Developer Intern");
    expect(parsed.internships[0].company).toBe("Wedd.ai");
    expect(parsed.internships[0].description).toContain("idempotent");
    expect(parsed.internships[1].role).toBe("Flutter Developer Intern");
    expect(parsed.internships[1].company).toBe("Printila Services Private Limited");
    expect(parsed.internships[1].description).toContain("workflows");

    // Projects: single project, tech stack line merged into technologies, wrapped line merged into description
    expect(parsed.projects).toHaveLength(1);
    expect(parsed.projects[0].title).toBe("SafeSync - Smart Tourist Safety System");
    expect(parsed.projects[0].technologies).toEqual(
      expect.arrayContaining(["React", "Node.js", "Express", "Solidity", "Hardhat"])
    );
    expect(parsed.projects[0].description).toContain("via interactive Leaflet heatmaps.");
  });

  it("scores startup relevance deterministically and avoids perfect scores on missing profiles", async () => {
    const signoz = await Startup.findOne({ slug: "signoz" }).lean();
    expect(signoz).toBeTruthy();

    const emptyMatch = calculateStartupMatch(
      {
        skills: [],
        desiredRoles: [],
        preferredIndustries: [],
        preferredLocations: [],
        workMode: "any",
        location: null,
        projects: [],
        internships: [],
        experience: [],
        education: [],
      },
      signoz!
    );
    expect(emptyMatch.totalScore).toBe(0);
    expect(emptyMatch.missingDataHints.length).toBeGreaterThan(0);

    const strongProfile = {
      skills: ["Go", "TypeScript", "React", "ClickHouse", "Docker", "Kubernetes"],
      desiredRoles: ["Full Stack Engineer", "Backend Engineer"],
      preferredIndustries: ["Developer Tools"],
      preferredLocations: ["Bengaluru, India"],
      workMode: "hybrid" as const,
      location: "Bengaluru, India",
      projects: [
        {
          title: "OpenTelemetry Collector UI",
          description: "Built Go and React observability dashboard backed by ClickHouse.",
          technologies: ["Go", "React", "ClickHouse"],
          url: "https://github.com/aarav-sharma/otel-ui",
        },
      ],
      internships: [],
      experience: [],
      education: [{ college: "IIT Madras", degree: "B.Tech", graduationYear: 2026 }],
    };

    const strongMatch = calculateStartupMatch(strongProfile, signoz!);
    expect(strongMatch.totalScore).toBeGreaterThanOrEqual(75);
    expect(strongMatch.breakdown).toHaveLength(5);
    expect(strongMatch.summaryReason).toContain("Matches on");

    // Weak / misaligned startup must score substantially lower than strong match
    const lenskart = await Startup.findOne({ slug: "lenskart" }).lean();
    expect(lenskart).toBeTruthy();
    const weakMatch = calculateStartupMatch(strongProfile, lenskart!);
    expect(weakMatch.totalScore).toBeLessThanOrEqual(40);
    expect(strongMatch.totalScore - weakMatch.totalScore).toBeGreaterThanOrEqual(35);

    // Changing skills & removing projects must dynamically reduce score
    const reducedProfile = {
      ...strongProfile,
      skills: ["HTML", "CSS"],
      projects: [],
    };
    const reducedMatch = calculateStartupMatch(reducedProfile, signoz!);
    expect(reducedMatch.totalScore).toBeLessThan(strongMatch.totalScore - 30);
  });

  it("generates cold emails via deterministic fallback when Groq key is absent and via Groq when configured", async () => {
    const user = await User.findOne({ email: "aarav@example.com" }).lean();
    const signoz = await Startup.findOne({ slug: "signoz" }).lean();
    const founder = await Founder.findOne({
      startupId: signoz!._id,
      fullName: "Pranay Prateek",
    }).lean();

    const profileData = {
      userId: user!._id,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      location: "Bengaluru, India",
      linkedinUrl: "https://linkedin.com/in/aarav-sharma",
      portfolioUrl: "https://github.com/aarav-sharma",
      headline: "B.Tech CS Student",
      education: [{ college: "IIT Madras", degree: "B.Tech", graduationYear: 2026 }],
      skills: ["TypeScript", "React", "Go", "ClickHouse"],
      internships: [],
      experience: [],
      projects: [
        {
          title: "OpenTelemetry Collector UI",
          description: "Built Go and React telemetry explorer",
          technologies: ["Go", "React", "ClickHouse"],
          url: "https://github.com/aarav-sharma/otel-ui",
        },
      ],
      achievements: ["SIH Finalist 2025"],
      desiredRoles: ["Full Stack Engineer"],
      preferredIndustries: ["Developer Tools"],
      preferredLocations: ["Bengaluru, India"],
      workMode: "hybrid" as const,
      preferredStages: ["Seed"],
    };

    const completion = calculateProfileCompletion(profileData);
    expect(completion).toBeGreaterThan(75);
    await CandidateProfile.findOneAndUpdate(
      { userId: user!._id },
      { $set: { ...profileData, profileCompletion: completion, onboardingCompleted: true } },
      { upsert: true, returnDocument: "after" }
    );

    const match = calculateStartupMatch(profileData, signoz!);

    // 1. Without GROQ_API_KEY -> template fallback (clean human prose, no founding-year trivia, no bullet dump)
    delete process.env.GROQ_API_KEY;
    const chargebee = await Startup.findOne({ slug: "chargebee" }).lean();
    const chargebeeFounder = await Founder.findOne({ startupId: chargebee!._id }).lean();
    const multiBulletCandidate = {
      ...profileData,
      skills: ["React", "MySQL", "AWS", "TypeScript"],
      internships: [
        {
          company: "Wedd.ai",
          role: "Full Stack Developer Intern",
          duration: "July 2026 - October 2026",
          description: [
            "• Built end-to-end payment system with sub-300ms API response times and idempotent webhook handling.",
            "• Engineered an AI agent automating guest management and onboarding.",
            "• Built a URL shortener and click-tracking service across 1,000+ interactions.",
          ].join("\n"),
        },
      ],
    };
    const chargebeeMatch = calculateStartupMatch(multiBulletCandidate, chargebee!);
    for (const style of ["professional", "concise", "warm"] as const) {
      const out = await generateOutreachEmail({
        candidate: multiBulletCandidate,
        startup: chargebee!,
        founder: chargebeeFounder!,
        match: chargebeeMatch,
        desiredRole: "Full Stack Engineer",
        style,
      });
      expect(out.generationMethod).toBe("template_fallback");
      expect(out.body).toContain("Aarav Sharma");
      expect(out.body).toContain("Chargebee");
      expect(out.body).not.toContain("Founded in");
      expect(out.body).not.toContain("•");
      expect(out.body).not.toContain("URL shortener");
      expect(out.wordCount).toBeGreaterThanOrEqual(140);
      expect(out.wordCount).toBeLessThanOrEqual(215);
      expect(out.candidateFactsUsed.length).toBeGreaterThan(0);
      expect(out.companyFactsUsed.length).toBeGreaterThan(0);
      expect(out.subject.length).toBeGreaterThan(5);
    }

    // 2. With GROQ_API_KEY mocked -> validates short/cliche draft and regenerates cleanly
    process.env.GROQ_API_KEY = "gsk_test_mock_key";
    process.env.GROQ_MODEL = "llama-3.3-70b-versatile";
    const validMockBody = [
      "Hi Pranay,",
      "",
      "I am Aarav Sharma, a Computer Science undergraduate at IIT Madras, and I am writing because SigNoz's focus on open-source observability backed by OpenTelemetry and ClickHouse connects closely with the monitoring and telemetry tooling I enjoy building.",
      "",
      "Technically, my core engineering experience centers on Go, TypeScript, React, and ClickHouse across backend trace ingestion pipelines, structured telemetry schemas, and developer query interfaces that keep trace collection reliable and straightforward to inspect.",
      "",
      "Recently, I built an OpenTelemetry Collector UI using Go, React, and ClickHouse to inspect active receivers, trace ingestion pipelines, and query workflows across collector instances without relying on heavyweight external monitoring dashboards.",
      "",
      "I am exploring a Full Stack Engineer internship or engineering opportunity at SigNoz where I can contribute to production observability features and learn alongside your core engineering team. Thank you for reading, and I would be glad to share my resume.",
      "",
      "Best regards,",
      "Aarav Sharma",
    ].join("\n");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    subject: "Quick chat",
                    body: "Hi Pranay,\n\nI am deeply inspired by your incredible work. Open to a 10-minute chat?\n\nBest,\nAarav Sharma",
                    personalisationAngle: "Short",
                    personalisationReason: "Inspired by team.",
                    candidateFactsUsed: ["Go"],
                    companyFactsUsed: ["SigNoz"],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    subject: "Exploring engineering opportunities at SigNoz",
                    body: validMockBody,
                    personalisationAngle: "OpenTelemetry & ClickHouse project overlap",
                    personalisationReason:
                      "Connects candidate's Go, React, and ClickHouse OpenTelemetry Collector UI project directly to SigNoz's observability architecture.",
                    candidateFactsUsed: [
                      "B.Tech Computer Science at NIT Trichy",
                      "OpenTelemetry Collector UI built with Go, React, and ClickHouse",
                    ],
                    companyFactsUsed: [
                      "SigNoz builds open-source OpenTelemetry observability backed by ClickHouse",
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    const aiOut = await generateOutreachEmail({
      candidate: profileData,
      startup: signoz!,
      founder: founder!,
      match,
      desiredRole: "Full Stack Engineer",
      style: "professional",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(aiOut.generationMethod).toBe("ai");
    expect(aiOut.modelUsed).toBe("llama-3.3-70b-versatile");
    expect(aiOut.wordCount).toBeGreaterThanOrEqual(140);
    expect(aiOut.candidateFactsUsed.length).toBeGreaterThan(0);
    expect(aiOut.companyFactsUsed.length).toBeGreaterThan(0);
    fetchSpy.mockRestore();
    delete process.env.GROQ_API_KEY;
  });

  it("enforces strict test-only recipient naajissiddiqui123@gmail.com across mailer and API routes", async () => {
    const user = await User.findOne({ email: "aarav@example.com" }).lean();
    const signoz = await Startup.findOne({ slug: "signoz" }).lean();
    const founder = await Founder.findOne({
      startupId: signoz!._id,
      fullName: "Pranay Prateek",
    }).lean();

    await SavedStartup.create({ userId: user!._id, startupId: signoz!._id });
    expect(await SavedStartup.countDocuments({ userId: user!._id })).toBe(1);

    const draft = await EmailDraft.create({
      userId: user!._id,
      startupId: signoz!._id,
      founderId: founder!._id,
      style: "concise",
      desiredRole: "Full Stack Engineer",
      subject: "Test Subject",
      body: "Hi Pranay, testing my edited outreach draft.",
      personalisationAngle: "Shared stack",
      personalisationReason: "Go and ClickHouse overlap",
      generationMethod: "template_fallback",
      status: "draft",
    });

    const sessionSpy = vi.spyOn(authModule, "getSessionUser").mockResolvedValue({
      userId: String(user!._id),
      email: user!.email,
      name: user!.name,
    });

    // 1. Direct mailer rejects non-permitted recipient, CC, and BCC
    await expect(
      sendSafeTestEmail({
        requestedRecipient: "pranay@signoz.io",
        subject: draft.subject,
        body: draft.body,
        startupName: signoz!.name,
        founderName: founder!.fullName,
        senderName: user!.name,
        senderEmail: user!.email,
      })
    ).rejects.toMatchObject({ code: "RECIPIENT_VIOLATION" });

    await expect(
      sendSafeTestEmail({
        requestedRecipient: FIXED_TEST_RECIPIENT,
        cc: "other@example.com",
        subject: draft.subject,
        body: draft.body,
        startupName: signoz!.name,
        founderName: founder!.fullName,
        senderName: user!.name,
        senderEmail: user!.email,
      })
    ).rejects.toMatchObject({ code: "RECIPIENT_VIOLATION" });

    // 2. API rejects manipulated recipient, to, cc, and bcc on both /api/emails/send and /api/emails/test-send
    for (const handler of [sendEmailPost, testSendAliasPost]) {
      const badRecipientRes = await handler(
        new Request("http://localhost/api/emails/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draftId: String(draft._id),
            recipientEmail: "pranay@signoz.io",
            subject: draft.subject,
            body: draft.body,
          }),
        })
      );
      expect(badRecipientRes.status).toBe(403);

      const badToRes = await handler(
        new Request("http://localhost/api/emails/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draftId: String(draft._id),
            to: "someone@example.com",
            subject: draft.subject,
            body: draft.body,
          }),
        })
      );
      expect(badToRes.status).toBe(403);

      const badCcRes = await handler(
        new Request("http://localhost/api/emails/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draftId: String(draft._id),
            cc: "cc@example.com",
            subject: draft.subject,
            body: draft.body,
          }),
        })
      );
      expect(badCcRes.status).toBe(403);

      const badBccRes = await handler(
        new Request("http://localhost/api/emails/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draftId: String(draft._id),
            bcc: "bcc@example.com",
            subject: draft.subject,
            body: draft.body,
          }),
        })
      );
      expect(badBccRes.status).toBe(403);
    }

    // 3. Missing SMTP credentials produce a useful 503 error and log failure
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    const missingSmtpRes = await sendEmailPost(
      new Request("http://localhost/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: String(draft._id),
          subject: draft.subject,
          body: draft.body,
        }),
      })
    );
    expect(missingSmtpRes.status).toBe(503);
    const missingJson = (await missingSmtpRes.json()) as { code?: string; error?: string };
    expect(missingJson.code).toBe("SMTP_NOT_CONFIGURED");
    expect(missingJson.error).toContain("SMTP credentials are not configured");

    // 4. Configured SMTP sends strictly to naajissiddiqui123@gmail.com and records test_sent
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "user@example.com";
    process.env.SMTP_PASS = "app-password-secret";
    process.env.TEST_EMAIL_RECIPIENT = FIXED_TEST_RECIPIENT;

    const verifyMock = vi.fn().mockResolvedValue(true);
    const sendMailMock = vi.fn().mockResolvedValue({
      messageId: "<test-msg-id@example.com>",
      accepted: [FIXED_TEST_RECIPIENT],
      rejected: [],
    });
    const transportSpy = vi.spyOn(nodemailer, "createTransport").mockReturnValue({
      verify: verifyMock,
      sendMail: sendMailMock,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const successRes = await sendEmailPost(
      new Request("http://localhost/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: String(draft._id),
          subject: "Updated Subject",
          body: "Hi Pranay, updated test body for Nodemailer verification.",
        }),
      })
    );
    expect(successRes.status).toBe(200);
    expect(verifyMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: FIXED_TEST_RECIPIENT,
        subject: "Updated Subject",
        text: "Hi Pranay, updated test body for Nodemailer verification.",
      })
    );
    const successBody = (await successRes.json()) as {
      result: { recipient: string; messageId: string };
      draft: { status: string; smtpSendStatus: string; lastTestRecipient: string };
    };
    expect(successBody.result.recipient).toBe(FIXED_TEST_RECIPIENT);
    expect(successBody.draft.status).toBe("test_sent");
    expect(successBody.draft.smtpSendStatus).toBe("accepted");
    expect(successBody.draft.lastTestRecipient).toBe(FIXED_TEST_RECIPIENT);

    const activities = await OutreachActivity.find({ draftId: draft._id }).sort({ createdAt: 1 }).lean();
    expect(activities.map((a) => a.action)).toEqual(["test_email_failed", "test_email_sent"]);

    transportSpy.mockRestore();
    sessionSpy.mockRestore();
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  });
});

