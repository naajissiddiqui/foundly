# Foundly

**Foundly** is an AI-assisted startup discovery and personalized cold-email outreach platform built for students, graduates, and job seekers exploring opportunities at Indian startups.

Rather than functioning as a conventional job board, Foundly centers on profile-driven startup matching, verified founder provenance, grounded cold-email generation, and safe outreach tracking.

---

## 1. Product Overview

Foundly guides candidates through an end-to-end discovery and outreach workflow:

1. Sign up and authenticate with secure session cookies.
2. Upload a PDF resume for structured extraction, or complete a multi-step candidate profile.
3. Review and edit extracted education, skills, internships, experience, projects, and career preferences.
4. Browse curated Indian startups ranked deterministically against your profile with transparent match breakdowns.
5. Inspect verified founder profiles with explicit email status and source provenance.
6. Generate personalized cold emails via Groq's open-weight models (with an automatic deterministic template fallback).
7. Edit, save, copy, and safely test-send emails strictly to your own authenticated email address.
8. Manage drafts, notes, status updates, and manual follow-up reminders in the Outreach Tracker.

## 2. Features

- **Authentication & Route Protection**: Password hashing via `bcryptjs`, HS256 JWT HTTP-only session cookies via `jose`, and Next.js 16 `proxy.ts` route protection.
- **Multi-Step Onboarding & PDF Resume Parsing**: Server-side PDF validation (MIME + `%PDF-` magic bytes + 5 MB cap) and text extraction via `unpdf` without fabricating missing fields.
- **Curated Indian Startup & Founder Database**: 30 real Indian startups and 59 founder records across Artificial Intelligence, Robotics & Artificial Intelligence, Developer Tools, Fintech, SaaS, Healthtech, E-commerce, Enterprise Technology, and Edtech, with explicit `sourceUrls` and direct founder contacts where available.
- **Explainable Matching Engine**: Deterministic weighted 100-point scoring across Skill Overlap (35%), Role Alignment (25%), Industry Preference (15%), Location Preference (10%), and Projects & Experience (15%).
- **Grounded Cold Email Studio**: Provider-independent email service via Groq API (`GROQ_MODEL` configurable) with automatic fallback to a deterministic template engine.
- **Safe Test-Only Email Sending (Nodemailer)**: Strictly enforces sending **only** to the hardcoded test recipient `naajissiddiqui123@gmail.com` via `POST /api/emails/send` (and `/api/emails/test-send`), rejects arbitrary `to`, `cc`, and `bcc` addresses server-side, and never sends emails to founders or startups.
- **Outreach Tracker & Dashboard**: Discovery recommendations, outreach status management, notes, follow-up reminders, and activity audit logs.

## 3. UI Overview

- **Dashboard**: `/dashboard` — Clean candidate overview, recommended startups, and active outreach drafts
- **Startup Discovery**: `/startups` — Search, filters, match scores, and bookmarking
- **Founder & Email Studio**: `/startups/[slug]` — Match breakdown, founder profiles with copyable emails, AI/template email generator, and safe test-send
- **Outreach Tracker**: `/outreach` — Drafts list, status workflow, notes, and activity history

## 4. Tech Stack

- **Framework**: Next.js 16 (App Router) with React 19 and TypeScript (strict mode)
- **Styling & UI**: Tailwind CSS v4, Radix UI primitives (`shadcn/ui` pattern), Lucide React, Geist Sans & Instrument Serif, Sonner
- **Database & ODM**: MongoDB Atlas with Mongoose
- **Validation**: Zod
- **AI Inference**: Groq Chat Completions API (configurable open-weight model) + deterministic template fallback
- **PDF Parsing**: `unpdf`
- **Email Delivery (Test Mode)**: Nodemailer

## 5. Architecture

- **Server-Only Integrations**: Database access (`src/lib/db.ts`), Groq API calls (`src/lib/email-generator.ts`), PDF parsing (`src/lib/resume-parser.ts`), and SMTP test-sending (`src/lib/mailer.ts`) execute exclusively in Next.js Route Handlers and server utilities.
- **Route Protection**: `src/proxy.ts` verifies the signed session cookie on protected routes (`/dashboard`, `/startups`, `/outreach`, `/profile`) and API routes independently validate sessions via `requireApiSession()`.
- **Rate Limiting**: `src/lib/rate-limit.ts` protects signup, login, resume parsing, email generation, and test-sending endpoints.

### API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Check MongoDB connectivity & AI/SMTP configuration status |
| `POST` | `/api/auth/signup` | Register user, create empty profile, issue session cookie |
| `POST` | `/api/auth/login` | Authenticate user and issue session cookie |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `GET` | `/api/auth/me` | Return current authenticated user & profile summary |
| `GET`, `PUT` | `/api/profile` | Read or update structured candidate profile |
| `POST` | `/api/resume/parse` | Upload PDF (max 5 MB) and extract structured fields |
| `GET` | `/api/startups` | Search, filter, sort, and paginate matched startups |
| `GET` | `/api/startups/[slug]` | Startup detail, founders, match breakdown, and existing drafts |
| `POST`, `DELETE` | `/api/startups/[slug]/save` | Bookmark or unbookmark a startup |
| `POST` | `/api/emails/generate` | Generate personalized email (Groq AI or template fallback) |
| `POST` | `/api/emails/send` | Send test-only email via Nodemailer strictly to `naajissiddiqui123@gmail.com` |
| `POST` | `/api/emails/test-send` | Alias enforcing the identical strict test-only recipient lock |
| `GET`, `POST` | `/api/outreach` | List outreach drafts/activity or create a draft |
| `GET`, `PATCH`, `DELETE` | `/api/outreach/[id]` | Inspect activity, edit draft/status/notes/follow-up, or delete |
| `GET` | `/api/dashboard` | Dashboard stats, chart data, top matches, and recent activity |

## 6. Project Structure

```text
src/
  app/
    (app)/                # Authenticated AppShell routes (dashboard, startups, outreach, profile)
    api/                  # Next.js App Router API endpoints
    login/, signup/       # Public auth pages
    page.tsx              # Public landing page
  components/
    layout/AppShell.tsx   # Sidebar & mobile navigation shell
    profile/              # Multi-step onboarding & profile editor
    ui/                   # Reusable shadcn-style Radix + Tailwind components
  data/
    indian-startups.ts    # Curated, sourced Indian startup & founder seed dataset
  lib/
    auth.ts               # Password hashing & JWT cookie utilities
    db.ts                 # Cached Mongoose connection helper
    email-generator.ts    # Groq provider + deterministic template fallback
    env.ts                # Zod environment validation
    mailer.ts             # Safe self-only test email sender
    matching.ts           # Deterministic weighted startup match engine
    profile-completion.ts # Profile completion percentage calculator
    rate-limit.ts         # In-memory sliding rate limiter
    resume-parser.ts      # PDF validation & structured field extraction
    sanitize.ts           # Input & URL sanitization
    validators.ts         # Shared Zod schemas
  models/                 # Mongoose schemas (User, CandidateProfile, Startup, Founder, SavedStartup, EmailDraft, OutreachActivity)
  scripts/
    seed.ts               # Idempotent database seed script
  tests/
    workflow.test.ts      # End-to-end integration tests with mongodb-memory-server
  proxy.ts                # Next.js 16 route protection proxy
```

## 7. Environment Setup

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

Required for full runtime:
- `MONGODB_URI`: MongoDB Atlas connection string.
- `SESSION_SECRET`: Random secret string (minimum 16 characters; required in production).

Optional (graceful fallbacks included):
- `GROQ_API_KEY`: Groq API key. If omitted, Foundly automatically uses the deterministic template engine.
- `GROQ_MODEL`: Open-weight Groq model identifier (defaults to `llama-3.3-70b-versatile`).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `TEST_EMAIL_RECIPIENT`: Required for Nodemailer test email sending. `TEST_EMAIL_RECIPIENT` is fixed to `naajissiddiqui123@gmail.com`.

## 8. Nodemailer & Strict Test-Only Email Sending

**Important Policy:** Foundly **cannot send emails to real founders or startups**. All email-sending endpoints (`POST /api/emails/send` and `POST /api/emails/test-send`) and `src/lib/mailer.ts` enforce a hardcoded, non-negotiable recipient lock to **`naajissiddiqui123@gmail.com`**. Any API request attempting to pass another `to`, `recipient`, `recipientEmail`, `cc`, or `bcc` address is rejected with HTTP `403`.

### Required SMTP Environment Variables

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username@gmail.com
SMTP_PASS=your-16-char-app-password
SMTP_FROM=Foundly Test <your-smtp-username@gmail.com>
TEST_EMAIL_RECIPIENT=naajissiddiqui123@gmail.com
```

### Configuring SMTP Locally (Example: Gmail App Password)

1. Enable 2-Step Verification on your Google account.
2. Create an App Password under Google Account → Security → App Passwords.
3. Add `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `TEST_EMAIL_RECIPIENT=naajissiddiqui123@gmail.com` to `.env.local` (never commit `.env.local`).
4. Restart `npm run dev`.

### Testing Email Sending

1. Open any startup page (e.g. `/startups/signoz`) or edit a draft in `/outreach`.
2. Generate or edit the email subject and body.
3. Confirm the visible label shows `Test recipient: naajissiddiqui123@gmail.com` (`Test-Only Mode`).
4. Click **Send Test Email** and confirm in the dialog.
5. If SMTP credentials are missing or invalid, Foundly displays a configuration/SMTP error and allows you to copy the email instead; successful sends record `status: "test_sent"` and `smtpSendStatus: "accepted"` in MongoDB.

## 9. MongoDB Setup

1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access from your local IP (or `0.0.0.0/0` for Vercel deployments).
3. Copy the connection string into `MONGODB_URI` in `.env.local`.

## 9. Groq Configuration

1. Generate an API key in the [Groq Console](https://console.groq.com/).
2. Set `GROQ_API_KEY` in `.env.local`.
3. Optionally configure `GROQ_MODEL` to any currently supported open-weight instruction model in Groq (e.g., `llama-3.3-70b-versatile`).
4. Without `GROQ_API_KEY`, the Cold Email Studio remains fully usable via the deterministic template engine.

## 10. Seed Database Instructions

Seed the curated Indian startups and founders idempotently:

```bash
npm run seed
```

## 11. Local Development

```bash
npm install
npm run seed
npm run dev
```

Open `http://localhost:3000`.

Run automated tests and production build verification:

```bash
npm test
npm run build
```

## 12. Vercel Deployment

1. Push the repository to GitHub/GitLab/Bitbucket (ensure `.env` and `.env.local` are excluded via `.gitignore`).
2. Import the repository into [Vercel](https://vercel.com/) with the default Next.js framework preset (`npm run build`).
3. Configure the following Environment Variables in Vercel Project Settings:
   - Required: `MONGODB_URI`, `SESSION_SECRET` (at least 16 random characters), `NEXT_PUBLIC_APP_URL` (your `https://<project>.vercel.app` URL)
   - Optional: `GROQ_API_KEY`, `GROQ_MODEL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `TEST_EMAIL_RECIPIENT`
4. Ensure MongoDB Atlas Network Access allows connections from Vercel (`0.0.0.0/0` in Atlas IP Access List, protected by database credentials).
5. Run `npm run seed` once against your production `MONGODB_URI` to populate the 30 startups and 59 founders.
6. Deploy and verify `/api/health` returns `{ "status": "ok", "database": "connected" }`.

## 13. Limitations

- **No Live Founder Sending**: Test sending is intentionally restricted strictly to the fixed test inbox (`naajissiddiqui123@gmail.com`).
- **No Automated Email Scraping or Live Verification**: Founder records mark unverified/undisclosed personal emails honestly as `unavailable` or `unknown` rather than guessing addresses.
- **Single-Node Rate Limiting**: `src/lib/rate-limit.ts` uses an in-memory map suitable for MVP/single-instance use; distributed multi-region enforcement would require an external store.
- **Rule-Based PDF Resume Parsing**: Scanned/image-only PDFs contain no selectable text and require manual review/editing.
