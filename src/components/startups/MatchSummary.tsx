import React from "react";
import { cn } from "@/lib/utils";

export interface MatchFactorItem {
  key: string;
  label: string;
  weightPercent: number;
  rawScore: number;
  weightedPoints: number;
  matchedItems: string[];
  evaluated?: boolean;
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
  breakdown = [],
  missingDataHints = [],
}: MatchSummaryProps) {
  const scoreTone =
    totalScore >= 70
      ? "text-emerald-700"
      : totalScore >= 50
      ? "text-neutral-950"
      : "text-neutral-600";

  return (
    <section
      aria-labelledby="match-summary-heading"
      className="space-y-5 border-b border-neutral-200 pb-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h2
            id="match-summary-heading"
            className="text-xs font-medium uppercase tracking-wider text-neutral-500"
          >
            Why {startupName} matches
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-neutral-800">{summaryReason}</p>
        </div>

        <div className="flex shrink-0 items-baseline gap-1.5">
          <span className={cn("text-3xl font-semibold tabular-nums", scoreTone)}>
            {totalScore}
          </span>
          <span className="text-xs tabular-nums text-neutral-400">/ 100</span>
        </div>
      </div>

      {breakdown.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {breakdown.map((factor) => (
            <div
              key={factor.key}
              className="space-y-1.5 rounded-sm border border-neutral-200 bg-[#faf9f6]/60 p-3"
            >
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-neutral-900">{factor.label}</span>
                <span className="shrink-0 tabular-nums text-neutral-500">
                  {factor.weightPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    factor.rawScore >= 70
                      ? "bg-emerald-700"
                      : factor.rawScore >= 40
                      ? "bg-neutral-800"
                      : "bg-neutral-400"
                  )}
                  style={{ width: `${Math.min(100, Math.max(0, factor.rawScore))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] tabular-nums text-neutral-600">
                <span>{factor.evaluated === false ? "Missing info" : `${factor.rawScore}%`}</span>
                <span>+{factor.weightedPoints} pts</span>
              </div>
              <p className="text-[11px] leading-snug text-neutral-600">{factor.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {missingDataHints.length > 0 && (
        <p className="text-xs text-neutral-500">
          Gaps: {missingDataHints.join(" ")}
        </p>
      )}
    </section>
  );
}
