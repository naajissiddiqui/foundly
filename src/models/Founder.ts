import mongoose, { Schema, type Model } from "mongoose";

export type FounderEmailStatus = "verified" | "unverified" | "unavailable" | "unknown";
export type EmailVerificationLevel =
  | "none"
  | "syntax"
  | "domain_mx"
  | "smtp_checked"
  | "third_party"
  | "public_disclosure";

export interface IFounder {
  _id: mongoose.Types.ObjectId;
  startupId: mongoose.Types.ObjectId;
  fullName: string;
  designation: string;
  professionalSummary: string;
  education: string | null;
  linkedinUrl: string | null;
  emails: string[];
  publicEmail: string | null;
  emailStatus: FounderEmailStatus;
  emailVerificationLevel: EmailVerificationLevel;
  emailSourceNote: string | null;
  sourceUrls: string[];
  createdAt: Date;
  updatedAt: Date;
}

const FounderSchema = new Schema<IFounder>(
  {
    startupId: {
      type: Schema.Types.ObjectId,
      ref: "Startup",
      required: true,
    },
    fullName: { type: String, required: true, trim: true, maxlength: 160 },
    designation: { type: String, required: true, trim: true, maxlength: 160 },
    professionalSummary: { type: String, required: true, trim: true, maxlength: 2000 },
    education: { type: String, trim: true, maxlength: 400, default: null },
    linkedinUrl: { type: String, trim: true, maxlength: 500, default: null },
    emails: {
      type: [String],
      default: [],
      set: (vals: string[]) =>
        Array.from(
          new Set(
            (vals ?? [])
              .map((v) => String(v).trim().toLowerCase())
              .filter(Boolean)
          )
        ),
    },
    publicEmail: { type: String, lowercase: true, trim: true, maxlength: 254, default: null },
    emailStatus: {
      type: String,
      enum: ["verified", "unverified", "unavailable", "unknown"],
      required: true,
      default: "unavailable",
    },
    emailVerificationLevel: {
      type: String,
      enum: ["none", "syntax", "domain_mx", "smtp_checked", "third_party", "public_disclosure"],
      default: "none",
    },
    emailSourceNote: { type: String, trim: true, maxlength: 500, default: null },
    sourceUrls: { type: [String], default: [] },
  },
  {
    timestamps: true,
  }
);

FounderSchema.index({ startupId: 1, fullName: 1 }, { unique: true });

export const Founder: Model<IFounder> =
  mongoose.models.Founder || mongoose.model<IFounder>("Founder", FounderSchema);

