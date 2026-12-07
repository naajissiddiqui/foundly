import mongoose, { Schema, type Model } from "mongoose";

export type EducationStatus = "currently_studying" | "graduated";

export interface IEducationEntry {
  college: string;
  degree: string;
  fieldOfStudy?: string | null;
  startYear?: number | null;
  graduationYear?: number | null;
  status?: EducationStatus | null;
  academicInfo?: string | null;
}

export interface IExperienceEntry {
  company: string;
  role: string;
  duration?: string | null;
  description?: string | null;
}

export interface IProjectEntry {
  title: string;
  description: string;
  technologies: string[];
  url?: string | null;
}

export type WorkModePreference = "remote" | "hybrid" | "onsite" | "any";

export interface ICandidateProfile {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  location?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  headline?: string | null;
  bio?: string | null;
  education: IEducationEntry[];
  skills: string[];
  internships: IExperienceEntry[];
  experience: IExperienceEntry[];
  projects: IProjectEntry[];
  achievements: string[];
  desiredRoles: string[];
  preferredIndustries: string[];
  preferredLocations: string[];
  workMode: WorkModePreference;
  preferredStages: string[];
  resumeFileName?: string | null;
  resumeUploadedAt?: Date | null;
  rawExtractedText?: string | null;
  profileCompletion: number;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const EducationSchema = new Schema<IEducationEntry>(
  {
    college: { type: String, required: true, trim: true, maxlength: 200 },
    degree: { type: String, required: true, trim: true, maxlength: 150 },
    fieldOfStudy: { type: String, trim: true, maxlength: 150, default: null },
    startYear: { type: Number, min: 1950, max: 2040, default: null },
    graduationYear: { type: Number, min: 1950, max: 2040, default: null },
    status: {
      type: String,
      enum: ["currently_studying", "graduated"],
      default: null,
    },
    academicInfo: { type: String, trim: true, maxlength: 300, default: null },
  },
  { _id: false }
);

const ExperienceSchema = new Schema<IExperienceEntry>(
  {
    company: { type: String, required: true, trim: true, maxlength: 160 },
    role: { type: String, required: true, trim: true, maxlength: 160 },
    duration: { type: String, trim: true, maxlength: 100, default: null },
    description: { type: String, trim: true, maxlength: 1200, default: null },
  },
  { _id: false }
);

const ProjectSchema = new Schema<IProjectEntry>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 1200 },
    technologies: { type: [String], default: [] },
    url: { type: String, trim: true, maxlength: 500, default: null },
  },
  { _id: false }
);

const CandidateProfileSchema = new Schema<ICandidateProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    location: { type: String, trim: true, maxlength: 120, default: null },
    linkedinUrl: { type: String, trim: true, maxlength: 500, default: null },
    portfolioUrl: { type: String, trim: true, maxlength: 500, default: null },
    headline: { type: String, trim: true, maxlength: 200, default: null },
    bio: { type: String, trim: true, maxlength: 1500, default: null },
    education: { type: [EducationSchema], default: [] },
    skills: { type: [String], default: [] },
    internships: { type: [ExperienceSchema], default: [] },
    experience: { type: [ExperienceSchema], default: [] },
    projects: { type: [ProjectSchema], default: [] },
    achievements: { type: [String], default: [] },
    desiredRoles: { type: [String], default: [] },
    preferredIndustries: { type: [String], default: [] },
    preferredLocations: { type: [String], default: [] },
    workMode: {
      type: String,
      enum: ["remote", "hybrid", "onsite", "any"],
      default: "any",
    },
    preferredStages: { type: [String], default: [] },
    resumeFileName: { type: String, trim: true, maxlength: 260, default: null },
    resumeUploadedAt: { type: Date, default: null },
    rawExtractedText: { type: String, maxlength: 25000, default: null },
    profileCompletion: { type: Number, min: 0, max: 100, default: 0 },
    onboardingCompleted: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

export const CandidateProfile: Model<ICandidateProfile> =
  mongoose.models.CandidateProfile ||
  mongoose.model<ICandidateProfile>("CandidateProfile", CandidateProfileSchema);
