import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Startup } from "@/models/Startup";
import { SavedStartup } from "@/models/SavedStartup";
import { jsonError, requireApiSession } from "@/lib/api-helpers";

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { slug } = await context.params;
  await connectDB();

  const startup = await Startup.findOne({ slug }).select("_id").lean();
  if (!startup) {
    return jsonError("Startup not found.", 404);
  }

  await SavedStartup.findOneAndUpdate(
    { userId: session.userId, startupId: startup._id },
    { $setOnInsert: { userId: session.userId, startupId: startup._id } },
    { upsert: true, returnDocument: "after" }
  );

  return NextResponse.json({ saved: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { slug } = await context.params;
  await connectDB();

  const startup = await Startup.findOne({ slug }).select("_id").lean();
  if (!startup) {
    return jsonError("Startup not found.", 404);
  }

  await SavedStartup.deleteOne({ userId: session.userId, startupId: startup._id });
  return NextResponse.json({ saved: false });
}

