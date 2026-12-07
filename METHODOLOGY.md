# Foundly — Engineering & Product Methodology

## 1. Approach

Foundly was designed around a single core principle: **high-signal startup outreach requires trust, explainability, and restraint**. Most candidate outreach tools optimize for volume—encouraging generic AI-generated blasts sent to guessed email addresses. In practice, early-stage founders immediately filter out templated flattery and hallucinated personalization.

We inverted that workflow:
1. Start with a structured, editable representation of the candidate (uploaded PDF resume or guided profile editor).
2. Score startups using a deterministic, inspectable 5-dimension weighted model rather than an opaque black-box LLM score.
3. Present startups alongside sourced company facts and founder profiles—preserving data integrity and never fabricating unverified records.
4. Generate thoughtful 150–200 word (4-paragraph) cold emails strictly grounded in supplied context and verified by an automated quality check, with a reliable deterministic fallback when LLM inference is unavailable.
5. Enforce a strict server-side test-only email lock (`naajissiddiqui123@gmail.com`) via Nodemailer so drafts can be previewed in a real inbox without spamming founders.

## 2. Data sourcing

The dataset covers **30 curated Indian technology startups** and **59 founders** across nine sectors: Artificial Intelligence, Robotics & Artificial Intelligence, Developer Tools, Fintech, SaaS, Healthtech, E-commerce, Enterprise Technology, and Edtech, spanning early-stage/Seed teams through late-stage growth startups.

Every record is backed by publicly verifiable sources:
- Official company websites and product/about pages
- Publicly maintained open-source repositories (e.g., GitHub organizations for developer-tools startups)
- Public company announcements, accelerator profiles, and Wikipedia/encyclopedic company records
- Public executive bios and LinkedIn profile URLs

Key data-integrity rules enforced in the schema (`Startup` and `Founder` models):
- **Provenance tracking**: Every startup and founder carries `sourceUrls` and `lastResearchedAt`.
- **Null over fabrication**: Where founder education, company size, or a direct email is not publicly confirmed, the database stores `null` rather than guessing.
- **Explicit status taxonomy**: `emailStatus` distinguishes `verified`, `unverified`, `unavailable`, and `unknown`, paired with `emailVerificationLevel` (`none`, `syntax`, `domain_mx`, `smtp_checked`, `third_party`, `public_disclosure`) and `emailSourceNote`.

## 3. Email-finding method

Foundly intentionally does **not** run automated internet scrapers or guess personal founder addresses (`first@domain.com` pattern guessing without verification frequently bounces or violates anti-spam norms). Instead, the data model supports a responsible, auditable founder-email discovery workflow:

### Responsible Discovery Sources
1. **Official contact and press pages**: Company `/contact`, `/team`, or `/press` disclosures.
2. **Publicly disclosed professional contact details**: Open-source maintainer metadata, conference speaker bios, or founder blog footers.
3. **Permitted business directories**: Commercial or public corporate registries where business contact data is published under clear terms.
4. **Email discovery services**: APIs that index publicly observed business emails and return confidence/source metadata.
5. **Domain-based verification tools**: Checking organizational domain mail configuration before accepting any candidate address.

### Verification Levels
- **Syntax validation**: RFC-compliant address formatting checks.
- **Domain / MX validation**: Confirming the target domain exists and publishes valid DNS MX records capable of receiving mail.
- **SMTP-level checks (where legally and technically appropriate)**: Performing non-intrusive `RCPT TO` probes without sending message payloads, respecting server rate limits and terms.
- **Third-party verification services**: Using specialized deliverability APIs that track bounce history, role-based inboxes, and disposable domains.

### Known Limitations of Email Verification
- **Catch-all (accept-all) domains**: Many startup mail servers accept any recipient during SMTP handshake and silently bounce or route later, making SMTP checks inconclusive.
- **Greylisting**: Mail servers temporarily reject unknown probing connections (`4xx`), causing transient false negatives.
- **Temporary delivery failures**: Rate limiting or transient DNS/network issues during checks.
- **False positives**: Valid mailbox existence does not confirm the inbox is actively monitored by the founder.
- **Changing professional addresses**: Founders change roles, domains, or aliases over time, requiring periodic `lastResearchedAt` re-validation.

## 4. Matching and personalisation

### Deterministic Matching Engine
Match scoring (`src/lib/matching.ts`) is 100% deterministic—no LLM is used for numerical scoring. Each startup receives a score out of 100 across five weighted dimensions:
- **Technical skills alignment (30%)**: Normalizes aliases (e.g., `reactjs` → `react`, `postgres` → `postgresql`, `ml` → `machine learning`) and awards full credit for exact matches plus capped partial credit (0.35×) for related cluster skills.
- **Project & experience relevance (25%)**: Scores each project, internship, and work entry independently against startup technologies and filtered domain concepts (stripping generic stopwords and giving zero free baseline credit).
- **Role / engineering opportunity relevance (20%)**: Compares desired roles against startup target functions, calibrated by the candidate's actual technical and project readiness for that company.
- **Industry & domain interest (15%)**: Rewards exact preferred sector matches and adjacent domain overlap (e.g., AI ↔ Robotics & AI / Developer Tools).
- **Education & location fit (10%)**: Evaluates relevant academic background, study/graduation status, and city/remote preferences.

Crucially, missing profile sections score `0` (never inflated) and emit actionable `missingDataHints` so candidates see what reduced a score and which specific evidence matched.

### Grounded Email Personalisation & Quality Validation
Email generation (`src/lib/email-generator.ts`) accepts structured candidate education, relevant skills, ranked work experiences and projects, verified startup facts, founder summary, and desired role. Both the Groq LLM pipeline and the deterministic fallback enforce:
- 4-paragraph candidate-to-founder structure targeting 150–200 words (never B2B sales/agency pitches or cliché filler)
- Strict factual grounding verified by `validateGeneratedEmail()` (word count, 4-paragraph cadence, real project/internship citation, numeric metric verification against source records, and startup-only tech anti-attribution checks with up to 2 corrective regenerations)
- Structured metadata (`personalisationAngle`, `personalisationReason`, `candidateFactsUsed`, `companyFactsUsed`) plus transparent AI vs. fallback tracking.

## 5. Tools and AI used

- **Groq API (Open-Weight Instruction Models)**: Configured via `GROQ_API_KEY` and `GROQ_MODEL` with automatic fallback across available organization models (`openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`) and strict JSON output validation.
- **Deterministic Fallback Engine**: Guarantees zero hard dependency on external AI availability; automatically produces 4-paragraph 150–200 word emails when `GROQ_API_KEY` is omitted, rate limits occur, or output fails quality validation.
- **PDF Parsing (`unpdf`) + Grounded Education Extraction**: Serverless-compatible PDF text/link extraction paired with a multi-line structural parser and optional Groq education enrichment verified strictly against raw resume text.

## 6. Tech stack and architecture

- **Next.js 16 (App Router) & TypeScript (strict)**: Unifies SSR/PPR pages and typed API Route Handlers in one deployable unit without separate backend microservices.
- **MongoDB Atlas + Mongoose**: Structured document storage for candidate education, experience, and projects alongside indexed collections (`Startup`, `Founder`, `SavedStartup`, `EmailDraft`, `OutreachActivity`) and a cached global connection helper (`src/lib/db.ts`).
- **Tailwind CSS v4 + Radix UI + Geist Sans & Instrument Serif + Sonner**: Clean editorial design system with collapsible desktop sidebar, responsive mobile drawer, and consistent typography.
- **Security**: `bcryptjs` password hashing, `jose` HS256 HTTP-only cookies, Next.js 16 `proxy.ts`, Zod request validation, input/URL sanitization, per-user/IP sliding-window rate limiting, and server-side enforcement that Nodemailer test sends only target `naajissiddiqui123@gmail.com`.

## 7. Costs

### Runtime Infrastructure Cost Profile
- **Vercel & MongoDB Atlas**: Both offer free/hobby tiers suitable for early MVP traffic; production scaling scales linearly with database storage, bandwidth, and serverless execution time.
- **Groq Inference**: Open-weight inference on Groq is fast and low-cost per 1M tokens, and Foundly's template fallback ensures zero mandatory AI spend for local testing or demo environments.

### Methodology for Estimating Email Discovery & Verification Cost per 1,000 Founders
Rather than quoting unverified or fluctuating vendor list prices, teams can estimate cost per 1,000 founders using a transparent unit-cost model:

$$\text{Cost}_{1000} = \left(1000 \times C_{\text{lookup}}\right) + \left(1000 \times R_{\text{hit}} \times C_{\text{verify}}\right) + \left(1000 \times R_{\text{manual}} \times \frac{T_{\text{min}}}{60} \times C_{\text{researcher}}\right)$$

Where:
- $C_{\text{lookup}}$: Effective per-contact credit cost of your chosen business directory or email discovery API (typically billed per matched or attempted lookup).
- $R_{\text{hit}}$: Proportion of founders returning a candidate email ($0 \le R_{\text{hit}} \le 1$) that then requires verification.
- $C_{\text{verify}}$: Per-address cost of domain/MX/SMTP/third-party verification (multiplied by retry factor if re-verifying quarterly).
- $R_{\text{manual}}$: Fraction of high-priority founders requiring manual verification on official websites/press pages when automated lookup is inconclusive.
- $T_{\text{min}}$ and $C_{\text{researcher}}$: Average minutes spent per manual check and hourly researcher cost.

Running local syntax + DNS MX checks first before invoking paid verification APIs reduces $R_{\text{hit}} \times C_{\text{verify}}$ by filtering malformed or dead domains upfront.

## 8. Limitations and trade-offs

- **Self-Test Mailer Guard**: Email delivery routes to a fixed self-test recipient to prevent unintended live founder blasts while allowing end-to-end SMTP verification.
- **Hybrid Rule-Based + Groq-Assisted PDF Parsing**: Deterministic extraction handles standard layouts without hallucination while optional Groq structured enrichment resolves multi-line education blocks; scanned/image-only PDFs still require manual review or editing.
- **In-Memory Rate Limiter**: Lightweight and dependency-free for single-instance deployment; multi-region serverless scale would benefit from Redis/Upstash rate limiting later.
- **Seed Dataset Size**: Focused on 30 well-verified Indian startups rather than hundreds of unverified scraped rows.

## 9. Beyond the product

With additional engineering time and appropriate permissions/budgets, Foundly could evolve toward:
1. **Verified Founder Opt-In Directory**: Allowing Indian startup founders to opt in, publish verified outreach preferences (e.g., preferred roles, portfolio links to include), and update team status directly.
2. **Scheduled Provenance Refresh Pipeline**: Periodic automated checks on company websites and DNS/MX health to keep `lastResearchedAt` fresh without scraping personal data.
3. **Human-Reviewed Semantic Matching**: Combining deterministic weighted scoring with opt-in embeddings for deeper project-description matching while preserving per-factor explainability.
4. **OAuth Gmail/Outlook Draft Export**: Creating drafts directly in a candidate's own email client ("Compose in Gmail" / draft sync) so candidates retain full manual control before ever clicking Send.

