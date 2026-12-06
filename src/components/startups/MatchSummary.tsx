import React from "react";
import { cn } from "@/lib/utils";

export interface MatchFactorItem {
  key: string;
  label: string;
  weightPercent: number;
  rawScore: number;
  weightedPoints: number;
  matchedItems: string[];
  explanation: string;
}

interface CandidateConnectionContext {
  skills?: string[];
  projects?: Array<{
    title: string;
    technologies: string[];
  }>;
}

interface MatchSummaryProps {
  startupName: string;
  startupTechnologies?: string[];
  totalScore: number;
  summaryReason: string;
  breakdown?: MatchFactorItem[];
  missingDataHints?: string[];
  candidate?: CandidateConnectionContext;
}

export function MatchSummary({
  startupName,
  totalScore,
  summaryReason,
}: MatchSummaryProps) {
  const scoreTone =
    totalScore >= 65
      ? "text-emerald-700"
      : totalScore >= 40
      ? "text-neutral-950"
      : "text-neutral-600";

  return (
    <section
      aria-labelledby="match-summary-heading"
      className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-6 sm:flex-row sm:items-end"
    >
      <div className="space-y-1">
        <h2
          id="match-summary-heading"
          className="text-xs font-medium uppercase tracking-wider text-neutral-500"
        >
          Why {startupName} matches
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-neutral-800">{summaryReason}</p>
      </div>

      <div className="flex shrink-0 items-baseline gap-1.5">
        <span className={cn("text-3xl font-semibold tabular-nums", scoreTone)}>
          {totalScore}
        </span>
        <span className="text-xs tabular-nums text-neutral-400">/ 100</span>
      </div>
    </section>
  );
}
