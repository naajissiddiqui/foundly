"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { getMatchCategory, type MatchCategory } from "@/lib/matching";
import { Button } from "@/components/ui/button";

export interface StartupRowData {
  _id: string;
  name: string;
  slug: string;
  description: string;
  industry: string;
  website: string;
  location: string;
  fundingStage: string | null;
  companySize?: string | null;
  technologies?: string[];
  targetRoles?: string[];
  isSaved?: boolean;
  founders?: Array<{
    _id?: string;
    fullName: string;
    designation: string;
  }>;
  match: {
    totalScore: number;
    category?: MatchCategory;
    summaryReason: string;
  };
}

interface StartupRowProps {
  startup: StartupRowData;
  onToggleSave?: (startup: StartupRowData) => void;
  togglingSave?: boolean;
  compact?: boolean;
}

export function StartupRow({
  startup,
  onToggleSave,
  togglingSave = false,
  compact = false,
}: StartupRowProps) {
  const techList = startup.technologies ?? [];
  const visibleTech = techList.slice(0, compact ? 5 : 6);
  const extraTechCount = Math.max(0, techList.length - visibleTech.length);

  const category = startup.match.category ?? getMatchCategory(startup.match.totalScore);

  const scoreTone =
    startup.match.totalScore >= 75
      ? "text-emerald-700"
      : startup.match.totalScore >= 55
      ? "text-neutral-950"
      : "text-neutral-500";

  return (
    <article className="group grid grid-cols-1 gap-3 bg-white px-5 py-4 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#faf9f6] sm:grid-cols-[minmax(0,1fr)_172px] sm:items-start sm:gap-6 sm:px-6">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <Link
            href={`/startups/${startup.slug}`}
            className="text-[15px] font-semibold leading-snug tracking-tight text-neutral-950 hover:underline underline-offset-4"
          >
            {startup.name}
          </Link>
          <span className="text-xs text-neutral-500">
            {startup.location} · {startup.industry}
            {startup.fundingStage ? ` · ${startup.fundingStage}` : ""}
          </span>
        </div>

        <p className="line-clamp-2 max-w-4xl text-[13px] leading-snug text-neutral-600">
          {startup.description}
        </p>

        {visibleTech.length > 0 && (
          <p className="text-xs leading-snug text-neutral-500">
            {visibleTech.join(" · ")}
            {extraTechCount > 0 ? ` · +${extraTechCount}` : ""}
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-row items-center justify-between gap-2 sm:flex-col sm:items-end sm:justify-start sm:gap-2.5">
        <div className="flex items-baseline gap-1.5 whitespace-nowrap sm:text-right">
          <span className={cn("text-xs font-medium", scoreTone)}>{category}</span>
          <span className={cn("text-sm font-semibold tabular-nums", scoreTone)}>
            {startup.match.totalScore}%
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleSave && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={togglingSave}
              onClick={() => onToggleSave(startup)}
              aria-label={
                startup.isSaved ? `Remove ${startup.name} from saved` : `Save ${startup.name}`
              }
              title={startup.isSaved ? "Saved" : "Save startup"}
              className="h-8 w-8 shrink-0 text-neutral-500 hover:text-neutral-950"
            >
              <Bookmark
                className={cn(
                  "h-3.5 w-3.5 transition-[color,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  startup.isSaved ? "scale-105 fill-neutral-950 text-neutral-950" : ""
                )}
              />
            </Button>
          )}
          <Button variant="outline" size="sm" asChild className="group/btn h-8 shrink-0 px-2.5 text-xs">
            <Link href={`/startups/${startup.slug}`}>
              Explore Company
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
