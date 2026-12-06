import { cache, Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Compass, MailCheck, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/lib/auth";

const getRequestSession = cache(getSessionUser);

async function LandingHeaderActions() {
  const session = await getRequestSession();

  if (session) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">Dashboard</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/profile" className="inline-flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            <span className="max-w-[140px] truncate">{session.name || "My Profile"}</span>
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/login">Sign in</Link>
      </Button>
      <Button size="sm" asChild>
        <Link href="/signup">Get started</Link>
      </Button>
    </div>
  );
}

async function LandingHeroActions() {
  const session = await getRequestSession();

  if (session) {
    return (
      <div className="motion-text-fade motion-delay-4 mt-8 flex flex-wrap items-center gap-3">
        <Button size="lg" asChild className="group">
          <Link href="/dashboard">
            Open Dashboard
            <ArrowRight className="h-4 w-4 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
          </Link>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <Link href="/profile" className="inline-flex items-center gap-1.5">
            <User className="h-4 w-4" />
            View Profile
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="motion-text-fade motion-delay-4 mt-8 flex flex-wrap items-center gap-3">
      <Button size="lg" asChild className="group">
        <Link href="/signup">
          Create candidate workspace
          <ArrowRight className="h-4 w-4 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
        </Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link href="/login">Sign in</Link>
      </Button>
    </div>
  );
}

async function LandingSectorAction() {
  const session = await getRequestSession();

  return (
    <Button variant="outline" size="sm" asChild className="motion-fade motion-delay-5">
      <Link href={session ? "/startups" : "/signup"}>Explore directory</Link>
    </Button>
  );
}

const HIGHLIGHTS = [
  {
    icon: Compass,
    title: "Curated Indian Startup Graph",
    description:
      "30 Indian technology startups across AI, Developer Tools, Fintech, SaaS, Healthtech, Enterprise, E-commerce, and Edtech—complete with founder provenance.",
  },
  {
    icon: Sparkles,
    title: "Deterministic Weighted Matching",
    description:
      "Transparent 100-point scoring across skills, roles, industry, location, and projects—showing evidence and gaps rather than opaque AI scores.",
  },
  {
    icon: MailCheck,
    title: "Grounded Cold Email Drafting",
    description:
      "Generate concise founder outreach grounded in your real experience and each startup's product stack, with review, editing, and outreach tracking.",
  },
];

const SECTORS = [
  "Artificial Intelligence",
  "Developer Tools",
  "Fintech",
  "SaaS",
  "Healthtech",
  "Enterprise Technology",
  "E-commerce",
  "Edtech",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-neutral-950">
      <header className="motion-fade border-b border-neutral-200 bg-white/95">
        <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between px-4 sm:px-8 lg:px-12 xl:px-16">
          <Link href="/" className="flex items-center gap-2.5 transition-opacity duration-150 hover:opacity-80">
            <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-neutral-950 text-[11px] font-semibold text-white">
              F
            </span>
            <span className="font-serif text-lg tracking-tight text-neutral-950">Foundly</span>
          </Link>
          <Suspense fallback={<Skeleton className="h-8 w-36" />}>
            <LandingHeaderActions />
          </Suspense>
        </div>
      </header>

      <main>
        <section className="mx-auto w-full max-w-[1600px] px-4 pb-16 pt-14 sm:px-8 lg:px-12 lg:pt-20 xl:px-16">
          <div className="max-w-3xl">
            <p className="motion-text-fade text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              India · Startup Intelligence &amp; Founder Outreach
            </p>
            <h1 className="mt-4 font-serif text-5xl font-normal tracking-tight text-neutral-950 sm:text-6xl sm:leading-[1.06]">
              <span className="motion-hero-line motion-delay-1 block">Find the right Indian startups</span>
              <span className="motion-hero-line motion-delay-2 block">
                and write cold emails <em className="italic">worth reading.</em>
              </span>
            </h1>
            <p className="motion-text-fade motion-delay-3 mt-5 max-w-2xl text-base leading-relaxed text-neutral-600">
              Upload your resume once. Foundly matches your skills and projects against curated Indian tech companies, explains every fit score transparently, and helps you draft grounded founder emails.
            </p>
            <Suspense
              fallback={
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Skeleton className="h-10 w-52" />
                  <Skeleton className="h-10 w-28" />
                </div>
              }
            >
              <LandingHeroActions />
            </Suspense>
            <div className="motion-text-fade motion-delay-5 mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-700" />
                Zero fabricated founder emails
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-700" />
                Explainable 100-point matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-700" />
                PDF resume parsing with full review
              </span>
            </div>
          </div>

          <div className="mt-16 grid divide-y divide-neutral-200 border border-neutral-200 bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
            {HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              const delayClass =
                idx === 0 ? "motion-delay-3" : idx === 1 ? "motion-delay-4" : "motion-delay-5";
              return (
                <div
                  key={item.title}
                  className={`motion-text-fade ${delayClass} p-6 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#faf9f6]`}
                >
                  <Icon className="h-4 w-4 text-neutral-950" />
                  <h2 className="mt-4 text-sm font-semibold tracking-tight text-neutral-950">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-t border-neutral-200 bg-[#faf9f6] py-12">
          <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-12 xl:px-16">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="motion-text-fade motion-delay-4">
                <h2 className="font-serif text-2xl font-normal tracking-tight text-neutral-950">
                  Sectors covered
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Every startup and founder record includes sourced company details and direct founder contacts where available.
                </p>
              </div>
              <Suspense fallback={<Skeleton className="h-8 w-32" />}>
                <LandingSectorAction />
              </Suspense>
            </div>
            <div className="motion-text-fade motion-delay-6 mt-5 flex flex-wrap gap-2">
              {SECTORS.map((sector) => (
                <span
                  key={sector}
                  className="rounded-sm border border-neutral-200 bg-white px-2.5 py-1 text-xs text-neutral-700 transition-colors duration-180 hover:border-neutral-300"
                >
                  {sector}
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 bg-white py-6">
        <div className="motion-fade motion-delay-6 mx-auto flex w-full max-w-[1600px] flex-col items-start justify-between gap-2 px-4 text-xs text-neutral-500 sm:flex-row sm:items-center sm:px-8 lg:px-12 xl:px-16">
          <span>Foundly — Profile-driven Indian startup discovery &amp; founder outreach</span>
          <span>Curated startup intelligence &amp; founder outreach</span>
        </div>
      </footer>
    </div>
  );
}
