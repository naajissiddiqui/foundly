import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { EmailDraft } from "@/models/EmailDraft";
import { OutreachActivity } from "@/models/OutreachActivity";
import { isValidObjectId, jsonError, requireApiSession } from "@/lib/api-helpers";
import { updateDraftSchema } from "@/lib/validators";
import { sanitizeText } from "@/lib/sanitize";
import { formatEditorialDate } from "@/lib/utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return jsonError("Invalid draft ID.", 400);
  }

  await connectDB();
  const draft = await EmailDraft.findOne({ _id: id, userId: session.userId })
    .populate("startupId", "name slug industry location")
    .populate("founderId", "fullName designation emails publicEmail linkedinUrl")
    .lean();

  if (!draft) {
    return jsonError("Draft not found.", 404);
  }

  const activities = await OutreachActivity.find({
    draftId: draft._id,
    userId: session.userId,
  })
    .sort({ createdAt: -1 })
    .lean();

  return NextResponse.json({ draft, activities });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return jsonError("Invalid draft ID.", 400);
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = updateDraftSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid draft update payload.", 400, parsed.error.flatten().fieldErrors);
    }

    await connectDB();
    const draft = await EmailDraft.findOne({ _id: id, userId: session.userId });
    if (!draft) {
      return jsonError("Draft not found.", 404);
    }

    const updates = parsed.data;
    const activitiesToLog: Array<{
      action:
        | "draft_updated"
        | "status_changed"
        | "note_added"
        | "follow_up_scheduled";
      details: string;
    }> = [];

    if (updates.subject !== undefined) {
      draft.subject = sanitizeText(updates.subject, 240);
    }
    if (updates.body !== undefined) {
      draft.body = sanitizeText(updates.body, 6000);
    }
    if (updates.style !== undefined) {
      draft.style = updates.style;
    }
    if (updates.desiredRole !== undefined) {
      draft.desiredRole = sanitizeText(updates.desiredRole, 140);
    }
    if (updates.targetFounderEmail !== undefined) {
      draft.targetFounderEmail = updates.targetFounderEmail
        ? updates.targetFounderEmail.trim().toLowerCase()
        : null;
    }
    if (updates.subject !== undefined || updates.body !== undefined) {
      activitiesToLog.push({
        action: "draft_updated",
        details: "Edited draft subject or email body.",
      });
    }

    if (updates.status !== undefined && updates.status !== draft.status) {
      const prev = draft.status;
      draft.status = updates.status;
      activitiesToLog.push({
        action: "status_changed",
        details: `Changed status from ${prev.replace(/_/g, " ")} to ${updates.status.replace(/_/g, " ")}.`,
      });
    }

    if (updates.notes !== undefined && updates.notes !== draft.notes) {
      draft.notes = sanitizeText(updates.notes, 2000);
      activitiesToLog.push({
        action: "note_added",
        details: "Updated outreach notes.",
      });
    }

    if (updates.followUpDate !== undefined) {
      draft.followUpDate = updates.followUpDate ? new Date(updates.followUpDate) : null;
      activitiesToLog.push({
        action: "follow_up_scheduled",
        details: updates.followUpDate
          ? `Follow-up reminder scheduled for ${formatEditorialDate(updates.followUpDate)}.`
          : "Cleared follow-up reminder date.",
      });
    }

    await draft.save();

    if (activitiesToLog.length > 0) {
      await OutreachActivity.insertMany(
        activitiesToLog.map((act) => ({
          userId: session.userId,
          draftId: draft._id,
          startupId: draft.startupId,
          founderId: draft.founderId,
          action: act.action,
          details: act.details,
          metadata: {},
        }))
      );
    }

    const populated = await EmailDraft.findById(draft._id)
      .populate("startupId", "name slug industry location")
      .populate("founderId", "fullName designation emails publicEmail linkedinUrl")
      .lean();

    return NextResponse.json({ draft: populated });
  } catch (err) {
    console.error("Update draft error:", err);
    return jsonError("Unable to update draft.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return jsonError("Invalid draft ID.", 400);
  }

  await connectDB();
  const deleted = await EmailDraft.findOneAndDelete({
    _id: id,
    userId: session.userId,
  }).lean();

  if (!deleted) {
    return jsonError("Draft not found.", 404);
  }

  await OutreachActivity.deleteMany({ draftId: deleted._id, userId: session.userId });
  return NextResponse.json({ deleted: true });
}

