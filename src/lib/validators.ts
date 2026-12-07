import { z } from "zod";

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Please enter a valid email address").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const nullableYearSchema = z
  .preprocess((val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) return null;
      if (!/^\d{4}$/.test(trimmed)) return Number.NaN;
      return Number.parseInt(trimmed, 10);
    }
    return val;
  }, z.number().int("Year must be a 4-digit integer").min(1950, "Year must be 1950 or later").max(2040, "Year must be 2040 or earlier").nullable())
  .optional();

export const educationEntrySchema = z
  .object({
    college: z.string().trim().min(1, "Institution name is required").max(200),
    degree: z.string().trim().min(1, "Degree is required").max(150),
    fieldOfStudy: z.string().trim().max(150).nullable().optional(),
    startYear: nullableYearSchema,
    graduationYear: nullableYearSchema,
    status: z.enum(["currently_studying", "graduated"]).nullable().optional(),
    academicInfo: z.string().trim().max(300).nullable().optional(),
  })
  .refine(
    (entry) =>
      entry.startYear == null ||
      entry.graduationYear == null ||
      entry.startYear <= entry.graduationYear,
    {
      message: "Start year cannot be later than graduation year.",
      path: ["startYear"],
    }
  );

export const experienceEntrySchema = z.object({
  company: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(160),
  duration: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(1200).nullable().optional(),
});

export const projectEntrySchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(1200),
  technologies: z.array(z.string().trim().max(60)).max(20).default([]),
  url: z.string().trim().max(500).nullable().optional(),
});

export const candidateProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  location: z.string().trim().max(120).nullable().optional(),
  linkedinUrl: z.string().trim().max(500).nullable().optional(),
  portfolioUrl: z.string().trim().max(500).nullable().optional(),
  headline: z.string().trim().max(200).nullable().optional(),
  bio: z.string().trim().max(1500).nullable().optional(),
  education: z.array(educationEntrySchema).max(10).default([]),
  skills: z.array(z.string().trim().max(60)).max(50).default([]),
  internships: z.array(experienceEntrySchema).max(10).default([]),
  experience: z.array(experienceEntrySchema).max(10).default([]),
  projects: z.array(projectEntrySchema).max(10).default([]),
  achievements: z.array(z.string().trim().max(300)).max(15).default([]),
  desiredRoles: z.array(z.string().trim().max(100)).max(15).default([]),
  preferredIndustries: z.array(z.string().trim().max(100)).max(15).default([]),
  preferredLocations: z.array(z.string().trim().max(100)).max(15).default([]),
  workMode: z.enum(["remote", "hybrid", "onsite", "any"]).default("any"),
  preferredStages: z.array(z.string().trim().max(60)).max(10).default([]),
  onboardingCompleted: z.boolean().optional(),
});

export const generateEmailRequestSchema = z.object({
  startupId: z.string().trim().min(1),
  founderId: z.string().trim().min(1),
  targetFounderEmail: z.string().trim().email().max(254).nullable().optional(),
  desiredRole: z.string().trim().min(2).max(140),
  style: z.enum(["professional", "concise", "warm"]).default("professional"),
  saveDraft: z.boolean().optional().default(true),
  draftId: z.string().trim().optional(),
});

export const createDraftSchema = z.object({
  startupId: z.string().trim().min(1),
  founderId: z.string().trim().min(1),
  targetFounderEmail: z.string().trim().email().max(254).nullable().optional(),
  style: z.enum(["professional", "concise", "warm"]).default("professional"),
  desiredRole: z.string().trim().min(2).max(140),
  subject: z.string().trim().min(3).max(240),
  body: z.string().trim().min(10).max(6000),
  personalisationAngle: z.string().trim().min(3).max(400),
  personalisationReason: z.string().trim().min(3).max(1000),
  candidateFactsUsed: z.array(z.string().trim().max(300)).max(12).optional().default([]),
  companyFactsUsed: z.array(z.string().trim().max(300)).max(12).optional().default([]),
  generationMethod: z.enum(["ai", "template_fallback"]),
  modelUsed: z.string().trim().max(120).nullable().optional(),
  status: z
    .enum(["draft", "ready_to_test", "test_sent", "replied", "follow_up_due", "archived"])
    .optional(),
});

export const updateDraftSchema = z.object({
  subject: z.string().trim().min(3).max(240).optional(),
  body: z.string().trim().min(10).max(6000).optional(),
  targetFounderEmail: z.string().trim().email().max(254).nullable().optional(),
  style: z.enum(["professional", "concise", "warm"]).optional(),
  desiredRole: z.string().trim().min(2).max(140).optional(),
  status: z
    .enum(["draft", "ready_to_test", "test_sent", "replied", "follow_up_due", "archived"])
    .optional(),
  notes: z.string().trim().max(2000).optional(),
  followUpDate: z.string().datetime().nullable().optional(),
});

export const testSendSchema = z
  .object({
    draftId: z.string().trim().min(1),
    subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(240).optional(),
    body: z.string().trim().min(10, "Email body must be at least 10 characters").max(6000).optional(),
    recipientEmail: z.string().trim().optional(),
    to: z.string().trim().optional(),
    recipient: z.string().trim().optional(),
    cc: z.unknown().optional(),
    bcc: z.unknown().optional(),
  })
  .strict();

