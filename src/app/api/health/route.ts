import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { isGroqConfigured, isSmtpConfigured } from "@/lib/env";

export async function GET() {
  try {
    await connectDB();
    const state = mongoose.connection.readyState;
    return NextResponse.json({
      status: state === 1 ? "ok" : "degraded",
      database: state === 1 ? "connected" : "disconnected",
      aiConfigured: isGroqConfigured(),
      smtpConfigured: isSmtpConfigured(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    return NextResponse.json(
      {
        status: "error",
        database: "error",
        message,
      },
      { status: 503 }
    );
  }
}

