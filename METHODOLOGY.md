# Foundly — Engineering & Product Methodology

## 1. Approach

Foundly was designed around a single core principle: **high-signal startup outreach requires trust, explainability, and restraint**. Most candidate outreach tools optimize for volume—encouraging generic AI-generated blasts sent to guessed email addresses. In practice, early-stage founders immediately filter out templated flattery and hallucinated personalization.

We inverted that workflow:
1. Start with a structured, editable representation of the candidate (uploaded PDF resume or guided onboarding).
2. Score startups using a deterministic, inspectable weighted model rather than an opaque black-box LLM score.
3. Present startups alongside verified company facts and founder provenance—clearly separating what is known from what is unavailable.
4. Generate concise cold emails strictly grounded in supplied context, with a reliable deterministic template fallback when LLM inference is unavailable.
5. Restrict in-app sending exclusively to the candidate's own authenticated email address so drafts can be reviewed safely without spamming real founders.

## 2. Data sourcing

The initial dataset focuses on real Indian startups across eight sectors: Artificial Intelligence, Developer Tools, Fintech, SaaS, Healthtech, E-commerce, Enterprise Technology, and Edtech, spanning Seed/Bootstrapped teams through late-stage growth startups.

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
Match scoring (`src/lib/matching.ts`) is 100% deterministic—no LLM is used for numerical scoring. Each startup receives a score out of 100 across five configurable weights:
- **Technical / functional skill overlap (35%)**: Normalizes aliases (e.g., `reactjs` → `react`, `postgres` → `postgresql`, `ml` → `machine learning`) and awards full credit for exact matches plus half credit (0.5×) for adjacent cluster skills (e.g., `Next.js` ↔ `React`).
- **Desired role alignment (25%)**: Compares the candidate's target roles against each startup's functional target roles.
- **Industry preference (15%)**: Rewards exact sector matches and partial credit for adjacent domains (e.g., AI ↔ Developer Tools).
- **Location preference (10%)**: Matches Indian metro hubs (normalizing Bengaluru/Bangalore, Gurugram/Delhi NCR) and remote/hybrid preferences.
- **Project & experience relevance (15%)**: Evaluates candidate projects, internships, and work descriptions against the startup's stack and domain keywords.

Crucially, missing profile sections score `0` (never inflated to 100%) and emit actionable `missingDataHints` so users see why a score is lower and what to fill in.

### Grounded Email Personalisation
Email generation (`src/lib/email-generator.ts`) accepts only structured candidate context, verified startup facts, founder summary, desired role, and match breakdown. Both the Groq prompt and the deterministic template fallback enforce:
- Zero invented mutual connections, metrics, or product-usage claims
- Concise structure (under 130 words) in three selectable styles (`Professional`, `Concise`, `Warm & conversational`)
- Transparent explanation output (`personalisationAngle` and `personalisationReason`) plus clear labeling of whether AI or the fallback engine generated the copy.

## 5. Tools and AI used

- **Groq API (Open-Weight Instruction Models)**: Configured via `GROQ_API_KEY` and `GROQ_MODEL` (defaulting to `llama-3.3-70b-versatile`) with strict JSON output mode and a 12-second timeout.
- **Deterministic Template Fallback**: Guarantees zero hard dependency on AI availability or keys; automatically activates when `GROQ_API_KEY` is missing, rate limits are hit, requests time out, or schema validation fails.
- **PDF Parsing (`unpdf`)**: Serverless-compatible text extraction paired with deterministic regex/section parsing so nothing is hallucinated during resume import.

## 6. Tech stack and architecture

- **Next.js 16 (App Router) & TypeScript (strict)**: Unifies SSR/PPR pages and typed API Route Handlers in one deployable unit without separate backend microservices.
- **MongoDB Atlas + Mongoose**: Flexible document storage for nested candidate education/projects alongside indexed collections (`Startup`, `Founder`, `SavedStartup`, `EmailDraft`, `OutreachActivity`) and a cached global connection helper (`src/lib/db.ts`).
- **Tailwind CSS v4 + Radix UI + Recharts + Sonner**: Clean, restrained light-mode SaaS design system with responsive desktop sidebar and mobile drawer navigation.
- **Security**: `bcryptjs` password hashing, `jose` HS256 HTTP-only cookies, Next.js 16 `proxy.ts`, Zod request validation, input/URL sanitization, per-user/IP sliding-window rate limiting, and server-side enforcement that test emails only target `session.email`.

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

- **No External Founder Delivery**: Deliberately restricted to self-test sends to prevent misuse and uphold responsible outreach standards.
- **Rule-Based Resume Parsing vs. LLM Parsing**: Deterministic parsing avoids hallucinated resume entries and costs zero inference tokens, at the trade-off of needing user review for non-standard resume layouts or scanned PDFs.
- **In-Memory Rate Limiter**: Lightweight and dependency-free for single-instance deployment; multi-region serverless scale would benefit from Redis/Upstash rate limiting later.
- **Seed Dataset Size**: Focused on 30 well-verified Indian startups rather than hundreds of unverified scraped rows.

## 9. Beyond the product

With additional engineering time and appropriate permissions/budgets, Foundly could evolve toward:
1. **Verified Founder Opt-In Directory**: Allowing Indian startup founders to opt in, publish verified outreach preferences (e.g., preferred roles, portfolio links to include), and update team status directly.
2. **Scheduled Provenance Refresh Pipeline**: Periodic automated checks on company websites and DNS/MX health to keep `lastResearchedAt` fresh without scraping personal data.
3. **Human-Reviewed Semantic Matching**: Combining deterministic weighted scoring with opt-in embeddings for deeper project-description matching while preserving per-factor explainability.
4. **OAuth Gmail/Outlook Draft Export**: Creating drafts directly in a candidate's own email client ("Compose in Gmail" / draft sync) so candidates retain full manual control before ever clicking Send.

