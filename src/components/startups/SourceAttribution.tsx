import React from "react";
import { ExternalLink } from "lucide-react";
import { formatEditorialDate, formatSourceLabel } from "@/lib/utils";

interface SourceAttributionProps {
  sourceUrls: string[];
  lastResearchedAt: string;
  notes?: string[];
}

export function SourceAttribution({
  sourceUrls,
  lastResearchedAt,
  notes = [],
}: SourceAttributionProps) {
  const formattedDate = formatEditorialDate(lastResearchedAt);

  return (
    <section
      aria-labelledby="research-sources-heading"
      className="space-y-3 border-t border-neutral-200 pt-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="research-sources-heading"
          className="text-xs font-medium uppercase tracking-wider text-neutral-500"
        >
          Research sources
        </h2>
        <span className="text-xs text-neutral-500">
          Last researched: {formattedDate}
        </span>
      </div>

      {notes.length > 0 && (
        <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-neutral-600">
          {notes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      )}

      {sourceUrls.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {sourceUrls.map((url) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-neutral-600 underline underline-offset-2 hover:text-neutral-950"
            >
              {formatSourceLabel(url)}
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-xs text-neutral-500">No external source URLs recorded.</p>
      )}
    </section>
  );
}

