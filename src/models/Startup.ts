import mongoose, { Schema, type Model } from "mongoose";

export interface IStartup {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  industry: string;
  website: string;
  location: string;
  fundingStage: string | null;
  foundedYear: number | null;
  technologies: string[];
  targetRoles: string[];
  companySize: string | null;
  logoUrl: string | null;
  verifiedFacts: string[];
  sourceUrls: string[];
  lastResearchedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StartupSchema = new Schema<IStartup>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    industry: { type: String, required: true, trim: true, maxlength: 100 },
    website: { type: String, required: true, trim: true, maxlength: 500 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    fundingStage: { type: String, trim: true, maxlength: 80, default: null },
    foundedYear: { type: Number, min: 1990, max: 2030, default: null },
    technologies: { type: [String], default: [] },
    targetRoles: { type: [String], default: [] },
    companySize: { type: String, trim: true, maxlength: 80, default: null },
    logoUrl: { type: String, trim: true, maxlength: 500, default: null },
    verifiedFacts: { type: [String], default: [] },
    sourceUrls: { type: [String], default: [] },
    lastResearchedAt: { type: Date, required: true },
  },
  {
    timestamps: true,
  }
);

StartupSchema.index({ industry: 1, location: 1, fundingStage: 1 });
StartupSchema.index({ name: "text", description: "text", technologies: "text", industry: "text" });

export const Startup: Model<IStartup> =
  mongoose.models.Startup || mongoose.model<IStartup>("Startup", StartupSchema);
