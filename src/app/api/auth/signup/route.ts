import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { CandidateProfile } from "@/models/CandidateProfile";
import { attachSessionCookie, hashPassword, signSessionToken } from "@/lib/auth";
import { signupSchema } from "@/lib/validators";
import { sanitizeText } from "@/lib/sanitize";
import { calculateProfileCompletion } from "@/lib/profile-completion";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp, jsonError } from "@/lib/api-helpers";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`signup:${ip}`, 10, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many signup attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = (await request.json()) as unknown;
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid signup details.", 400, parsed.error.flatten().fieldErrors);
    }

    const name = sanitizeText(parsed.data.name, 120);
    const email = parsed.data.email.toLowerCase();

    await connectDB();

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return jsonError("An account with this email already exists.", 409);
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "candidate",
    });

    const initialCompletion = calculateProfileCompletion({
      fullName: name,
      email,
    });

    await CandidateProfile.create({
      userId: user._id,
      fullName: name,
      email,
      profileCompletion: initialCompletion,
      onboardingCompleted: false,
    });

    const token = await signSessionToken({
      userId: String(user._id),
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
        },
      },
      { status: 201 }
    );
    return attachSessionCookie(response, token);
  } catch (err) {
    console.error("Signup error:", err);
    return jsonError("Unable to create account right now.", 500);
  }
}

