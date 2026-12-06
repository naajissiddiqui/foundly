import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getSessionUser, type SessionPayload } from "./auth";

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      error: message,
      ...(details ? { details } : {}),
    },
    { status }
  );
}

export async function requireApiSession(): Promise<
  { session: SessionPayload; errorResponse: null } | { session: null; errorResponse: NextResponse }
> {
  const session = await getSessionUser();
  if (!session) {
    return {
      session: null,
      errorResponse: jsonError("Authentication required.", 401),
    };
  }
  return { session, errorResponse: null };
}

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

