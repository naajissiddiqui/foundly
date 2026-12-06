import mongoose, { Schema, type Model } from "mongoose";

export interface ISavedStartup {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  startupId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SavedStartupSchema = new Schema<ISavedStartup>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
  },
  {
    timestamps: true,
  }
);

SavedStartupSchema.index({ userId: 1, startupId: 1 }, { unique: true });

export const SavedStartup: Model<ISavedStartup> =
  mongoose.models.SavedStartup ||
  mongoose.model<ISavedStartup>("SavedStartup", SavedStartupSchema);

