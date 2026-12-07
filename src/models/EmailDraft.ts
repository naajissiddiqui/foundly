import mongoose, { Schema, type Model } from "mongoose";

export type EmailStyle = "professional" | "concise" | "warm";
export type EmailGenerationMethod = "ai" | "template_fallback";
export type OutreachStatus =
  | "draft"
  | "ready_to_test"
  | "test_sent"
  | "replied"
  | "follow_up_due"
  | "archived";

export interface IEmailDraft {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  startupId: mongoose.Types.ObjectId;
  founderId: mongoose.Types.ObjectId;
  targetFounderEmail?: string | null;
  style: EmailStyle;
  desiredRole: string;
  subject: string;
  body: string;
  personalisationAngle: string;
  personalisationReason: string;
  candidateFactsUsed: string[];
  companyFactsUsed: string[];
  generationMethod: EmailGenerationMethod;
  modelUsed: string | null;
  status: OutreachStatus;
  notes: string;
  followUpDate: Date | null;
  lastTestSentAt: Date | null;
  testSendMode: "smtp" | "local_simulation" | null;
  lastTestRecipient: string | null;
  smtpSendStatus: "accepted" | "failed" | null;
  lastSendError: string | null;
  lastMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const EmailDraftSchema = new Schema<IEmailDraft>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    founderId: { type: Schema.Types.ObjectId, ref: "Founder", required: true },
    targetFounderEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: null },
    style: {
      type: String,
      enum: ["professional", "concise", "warm"],
      required: true,
      default: "professional",
    },
    desiredRole: { type: String, required: true, trim: true, maxlength: 140 },
    subject: { type: String, required: true, trim: true, maxlength: 240 },
    body: { type: String, required: true, trim: true, maxlength: 6000 },
    personalisationAngle: { type: String, required: true, trim: true, maxlength: 400 },
    personalisationReason: { type: String, required: true, trim: true, maxlength: 1000 },
    candidateFactsUsed: { type: [String], default: [] },
    companyFactsUsed: { type: [String], default: [] },
    generationMethod: {
      type: String,
      enum: ["ai", "template_fallback"],
      required: true,
    },
    modelUsed: { type: String, trim: true, maxlength: 120, default: null },
    status: {
      type: String,
      enum: ["draft", "ready_to_test", "test_sent", "replied", "follow_up_due", "archived"],
      required: true,
      default: "draft",
    },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
    followUpDate: { type: Date, default: null },
    lastTestSentAt: { type: Date, default: null },
    testSendMode: {
      type: String,
      enum: ["smtp", "local_simulation"],
      default: null,
    },
    lastTestRecipient: { type: String, trim: true, lowercase: true, default: null },
    smtpSendStatus: {
      type: String,
      enum: ["accepted", "failed"],
      default: null,
    },
    lastSendError: { type: String, trim: true, maxlength: 500, default: null },
    lastMessageId: { type: String, trim: true, maxlength: 250, default: null },
  },
  {
    timestamps: true,
  }
);

EmailDraftSchema.index({ userId: 1, updatedAt: -1 });
EmailDraftSchema.index({ userId: 1, status: 1 });

export const EmailDraft: Model<IEmailDraft> =
  mongoose.models.EmailDraft || mongoose.model<IEmailDraft>("EmailDraft", EmailDraftSchema);

