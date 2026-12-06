"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatEditorialDate } from "@/lib/utils";
import type { MatchCategory } from "@/lib/matching";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StartupRow } from "@/components/startups/StartupRow";

interface OngoingOutreachItem {
  _id: string;
  status: "draft" | "ready_to_test" | "test_sent" | "replied" | "follow_up_due" | "archived";
  smtpSendStatus: "accepted" | "failed" | null;
  lastTestRecipient: string | null;
  lastTestSentAt: string | null;
  followUpDate: string | null;
  updatedAt: string;
  desiredRole: string;
  subject: string;
  startup: {
    _id: string;
    name: string;
    slug: string;
    industry: string;
  } | null;
  founder: {
    _id: string;
    fullName: string;
    designation: string;
  } | null;
}

interface DashboardData {
  user: { name: string; email: string };
  stats: {
    profileCompletion: number;
    onboardingCompleted: boolean;
    strongMatches: number;
    goodMatches: number;
    matchedStartups: number;
    totalStartups: number;
    savedStartups: number;
    draftEmails: number;
    testEmailsSent: number;
    totalOutreach: number;
  };
  recommendedStartups: Array<{
    _id: string;
    name: string;
    slug: string;
    industry: string;
    website: string;
    location: string;
    fundingStage: string | null;
    technologies: string[];
    description: string;
    founderCount: number;
    match: {
      totalScore: number;
      category?: MatchCategory;
      summaryReason: string;
    };
  }>;
  ongoingOutreach: OngoingOutreachItem[];
}

function getOutreachStatusMeta(item: OngoingOutreachItem): {
  statusLabel: string;
  nextAction: string;
  toneClass: string;
} {
  switch (item.status) {
    case "test_sent":
      return {
        statusLabel: "Email sent",
        nextAction: "Review or update notes",
        toneClass: "text-neutral-700",
      };
    case "ready_to_test":
      return {
        statusLabel: "Ready to send",
        nextAction: "Send or copy draft",
        toneClass: "text-neutral-800",
      };
    case "follow_up_due":
      return {
        statusLabel: item.followUpDate
          ? `Follow-up due ${formatEditorialDate(item.followUpDate)}`
          : "Follow-up due",
        nextAction: "Follow up on outreach",
        toneClass: "text-amber-700",
      };
    case "replied":
      return {
        statusLabel: "Replied (logged manually)",
        nextAction: "Review thread notes",
        toneClass: "text-emerald-700",
      };
    default:
      return {
        statusLabel: "Draft saved",
        nextAction: "Finish editing and review",
        toneClass: "text-neutral-600",
      };
  }
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/dashboard");
        if (!res.ok) throw new Error("Failed to load dashboard");
        const json = (await res.json()) as DashboardData;
        if (active) setData(json);
      } catch {
        if (active) setError("Could not load dashboard metrics. Check your database connection.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="border-t border-b border-neutral-200 py-10 text-center">
        <p className="text-sm font-medium text-neutral-900">
          {error || "Unable to load workspace"}
        </p>
        <Button size="sm" className="mt-4" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  const firstName = data.user.name.split(" ")[0] || "there";
  const nextStepSentence =
    !data.stats.onboardingCompleted
      ? "Finish adding your skills and project experience so company match rankings reflect your background."
      : data.stats.totalOutreach === 0
      ? "Explore your top-matched Indian startups below, review founder provenance, and prepare your first outreach draft."
      : "Review your top-matched companies or pick up your active founder drafts below.";

  return (
    <div className="motion-enter space-y-10">
      {/* A. Welcome section */}
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="font-serif text-3xl font-normal tracking-tight text-neutral-950">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm leading-relaxed text-neutral-600">{nextStepSentence}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link href="/profile">Update Profile</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/startups">Discover Startups</Link>
          </Button>
        </div>
      </section>

      {/* B. Compact overview */}
      <section
        aria-label="Workspace overview"
        className="grid grid-cols-1 divide-y divide-neutral-200 border-y border-neutral-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="py-4 sm:pr-6">
          <p className="text-xs text-neutral-500">Companies discovered</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">
            {data.stats.totalStartups}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {data.stats.strongMatches} strong match{data.stats.strongMatches === 1 ? "" : "es"} (75%+)
          </p>
        </div>

        <div className="py-4 sm:px-6">
          <p className="text-xs text-neutral-500">Saved companies</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">
            {data.stats.savedStartups}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            <Link
              href="/startups?saved=true"
              className="underline underline-offset-2 hover:text-neutral-900"
            >
              View saved list
            </Link>
          </p>
        </div>

        <div className="py-4 sm:pl-6">
          <p className="text-xs text-neutral-500">Emails sent</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">
            {data.stats.testEmailsSent}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {data.stats.draftEmails} active draft{data.stats.draftEmails === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      {/* C. Recommended companies (primary focus) */}
      <section aria-labelledby="recommended-heading" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2
            id="recommended-heading"
            className="text-xs font-medium uppercase tracking-wider text-neutral-500"
          >
            Recommended companies
          </h2>
          <Link
            href="/startups"
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 hover:text-neutral-950"
          >
            Browse all {data.stats.totalStartups} companies
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {data.recommendedStartups.length === 0 ? (
          <p className="border-t border-neutral-200 py-8 text-sm text-neutral-500">
            No startups loaded yet. Run the database seed script to populate Indian startups.
          </p>
        ) : (
          <div className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
            {data.recommendedStartups.map((startup) => (
              <StartupRow key={startup._id} startup={startup} compact />
            ))}
          </div>
        )}
      </section>

      {/* D. Continue your outreach */}
      <section aria-labelledby="continue-outreach-heading" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2
            id="continue-outreach-heading"
            className="text-xs font-medium uppercase tracking-wider text-neutral-500"
          >
            Continue your outreach
          </h2>
          <Link
            href="/outreach"
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 hover:text-neutral-950"
          >
            Outreach Tracker
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {data.ongoingOutreach.length === 0 ? (
          <p className="border-t border-neutral-200 py-6 text-xs leading-relaxed text-neutral-500">
            No active drafts yet. Open any company above to draft a founder email.
          </p>
        ) : (
          <div className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
            {data.ongoingOutreach.map((item) => {
              const meta = getOutreachStatusMeta(item);
              const startupSlug = item.startup?.slug;
              return (
                <div
                  key={item._id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#faf9f6] sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-semibold text-neutral-950">
                        {item.founder?.fullName || "Founder"}
                      </span>
                      <span className="text-neutral-400">·</span>
                      {startupSlug ? (
                        <Link
                          href={`/startups/${startupSlug}`}
                          className="font-medium text-neutral-800 hover:underline underline-offset-4"
                        >
                          {item.startup?.name}
                        </Link>
                      ) : (
                        <span className="text-neutral-700">{item.startup?.name || "Startup"}</span>
                      )}
                    </div>
                    <p className={`text-xs ${meta.toneClass}`}>{meta.statusLabel}</p>
                    <p className="text-[11px] text-neutral-500">
                      Updated {formatEditorialDate(item.updatedAt)} · Next: {meta.nextAction}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <Link
                      href={startupSlug ? `/startups/${startupSlug}` : "/outreach"}
                      className="group inline-flex items-center gap-1 text-xs font-medium text-neutral-900 underline underline-offset-4 transition-colors duration-150 hover:text-neutral-600"
                    >
                      Open draft
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
