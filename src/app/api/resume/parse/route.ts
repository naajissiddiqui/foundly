import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { requireApiSession, jsonError } from "@/lib/api-helpers";
import { MAX_RESUME_BYTES, parseResumePdf } from "@/lib/resume-parser";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const rl = checkRateLimit(`resume:${session.userId}`, 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many resume uploads. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return jsonError("Please attach a PDF resume file.", 400);
    }

    if (file.size === 0) {
      return jsonError("Uploaded file is empty.", 400);
    }

    if (file.size > MAX_RESUME_BYTES) {
      return jsonError("Resume must be 5 MB or smaller.", 400);
    }

    const isPdfMime =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMime) {
      return jsonError("Only PDF files are supported for resume parsing.", 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parsed = await parseResumePdf(buffer);

    await connectDB();
    await CandidateProfile.updateOne(
      { userId: session.userId },
      {
        $set: {
          resumeFileName: sanitizeText(file.name, 260),
          resumeUploadedAt: new Date(),
          rawExtractedText: parsed.rawTextPreview,
        },
      }
    );

    return NextResponse.json({
      fileName: file.name,
      parsed,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse uploaded resume.";
    return jsonError(message, 400);
  }
}

