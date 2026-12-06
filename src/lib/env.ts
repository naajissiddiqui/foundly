import { z } from "zod";

const serverEnvSchema = z.object({
  MONGODB_URI: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  GROQ_MODEL: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  SMTP_FROM: z.string().min(1).optional(),
  TEST_EMAIL_RECIPIENT: z.string().email().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cachedEnv && process.env.NODE_ENV === "production") {
    return cachedEnv;
  }
  const parsed = serverEnvSchema.safeParse({
    MONGODB_URI: process.env.MONGODB_URI || undefined,
    SESSION_SECRET: process.env.SESSION_SECRET || undefined,
    GROQ_API_KEY: process.env.GROQ_API_KEY || undefined,
    GROQ_MODEL: process.env.GROQ_MODEL || undefined,
    SMTP_HOST: process.env.SMTP_HOST || undefined,
    SMTP_PORT: process.env.SMTP_PORT || undefined,
    SMTP_SECURE: process.env.SMTP_SECURE || undefined,
    SMTP_USER: process.env.SMTP_USER || undefined,
    SMTP_PASS: process.env.SMTP_PASS || undefined,
    SMTP_FROM: process.env.SMTP_FROM || undefined,
    TEST_EMAIL_RECIPIENT: process.env.TEST_EMAIL_RECIPIENT || undefined,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    NODE_ENV: process.env.NODE_ENV || undefined,
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getMongoUri(): string {
  const uri = getEnv().MONGODB_URI;
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured. Add it to .env.local or Vercel Environment Variables to connect to MongoDB Atlas."
    );
  }
  return uri;
}

export function getSessionSecretBytes(): Uint8Array {
  const env = getEnv();
  const secret = env.SESSION_SECRET;
  if (!secret) {
    if (env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production (minimum 16 characters).");
    }
    return new TextEncoder().encode("foundly-local-dev-session-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

export function isSmtpConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export function isGroqConfigured(): boolean {
  return Boolean(getEnv().GROQ_API_KEY);
}

export function getGroqModel(): string {
  return getEnv().GROQ_MODEL ?? "llama-3.3-70b-versatile";
}

