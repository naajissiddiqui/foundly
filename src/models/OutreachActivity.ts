import mongoose, { Schema, type Model } from "mongoose";

export type OutreachAction =
  | "draft_created"
  | "draft_updated"
  | "email_regenerated"
  | "status_changed"
  | "test_email_sent"
  | "test_email_failed"
  | "locally_tested"
  | "note_added"
  | "follow_up_scheduled"
  | "draft_deleted";

export interface IOutreachActivity {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  draftId: mongoose.Types.ObjectId;
  startupId: mongoose.Types.ObjectId;
  founderId: mongoose.Types.ObjectId;
  action: OutreachAction;
  details: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const OutreachActivitySchema = new Schema<IOutreachActivity>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    draftId: { type: Schema.Types.ObjectId, ref: "EmailDraft", required: true },
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    founderId: { type: Schema.Types.ObjectId, ref: "Founder", required: true },
    action: {
      type: String,
      enum: [
        "draft_created",
        "draft_updated",
        "email_regenerated",
        "status_changed",
        "test_email_sent",
        "test_email_failed",
        "locally_tested",
        "note_added",
        "follow_up_scheduled",
        "draft_deleted",
      ],
      required: true,
    },
    details: { type: String, required: true, trim: true, maxlength: 600 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: true,
  }
);

OutreachActivitySchema.index({ userId: 1, createdAt: -1 });
OutreachActivitySchema.index({ draftId: 1, createdAt: -1 });

export const OutreachActivity: Model<IOutreachActivity> =
  mongoose.models.OutreachActivity ||
  mongoose.model<IOutreachActivity>("OutreachActivity", OutreachActivitySchema);

