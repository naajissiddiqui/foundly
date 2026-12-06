"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { formatSourceLabel } from "@/lib/utils";

export interface FounderProfileItem {
  _id: string;
  fullName: string;
  designation: string;
  professionalSummary: string;
  education: string | null;
  linkedinUrl: string | null;
  emails?: string[];
  publicEmail: string | null;
  emailStatus?: "verified" | "unverified" | "unavailable" | "unknown";
  emailVerificationLevel?: string;
  emailSourceNote?: string | null;
  sourceUrls: string[];
}

interface FounderProfileSectionProps {
  founders: FounderProfileItem[];
  startupName: string;
  selectedFounderId?: string;
}

export function getFounderEmails(founder: Pick<FounderProfileItem, "emails" | "publicEmail">): string[] {
  if (founder.emails && founder.emails.length > 0) {
    return founder.emails;
  }
  return founder.publicEmail ? [founder.publicEmail] : [];
}

export function FounderProfileSection({
  founders,
  startupName,
}: FounderProfileSectionProps) {
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  async function handleCopyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      toast.success("Copied");
      window.setTimeout(() => {
        setCopiedEmail((current) => (current === email ? null : current));
      }, 1500);
    } catch {
      toast.error("Could not copy email.");
    }
  }

  if (founders.length === 0) {
    return (
      <p className="text-sm text-neutral-500">No founder profiles recorded for this company yet.</p>
    );
  }

  return (
    <div className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
      {founders.map((founder) => {
        const emails = getFounderEmails(founder);

        return (
          <div key={founder._id} className="space-y-3 bg-white p-5">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-neutral-950">
                {founder.fullName}
              </h3>
              <p className="text-xs text-neutral-500">
                {founder.designation} · {startupName}
              </p>

              {emails.length > 0 && (
                <div className="mt-2 space-y-1">
                  {emails.map((email) => {
                    const isCopied = copiedEmail === email;
                    return (
                      <div
                        key={email}
                        className="flex items-center gap-2 text-xs text-neutral-700"
                      >
                        <span className="min-w-0 break-all text-neutral-800 select-all">
                          {email}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyEmail(email)}
                          title={`Copy ${email}`}
                          aria-label={`Copy email ${email}`}
                          className="inline-flex shrink-0 cursor-pointer items-center text-neutral-400 transition-colors duration-150 hover:text-neutral-950 focus-visible:text-neutral-950 focus-visible:outline-none"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-[13px] leading-relaxed text-neutral-700">
              {founder.professionalSummary}
            </p>

            {founder.education && (
              <p className="text-xs text-neutral-600">
                <span className="font-medium text-neutral-800">Education: </span>
                {founder.education}
              </p>
            )}

            {(founder.linkedinUrl || founder.sourceUrls.length > 0) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs">
                {founder.linkedinUrl && (
                  <a
                    href={founder.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-neutral-800 underline underline-offset-2 transition-colors duration-150 hover:text-neutral-950"
                  >
                    LinkedIn
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {founder.sourceUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-neutral-500 underline underline-offset-2 transition-colors duration-150 hover:text-neutral-900"
                  >
                    {formatSourceLabel(url)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
