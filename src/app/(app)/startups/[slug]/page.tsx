"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { MatchSummary, type MatchFactorItem } from "@/components/startups/MatchSummary";
import {
  FounderProfileSection,
  getFounderEmails,
  type FounderProfileItem,
} from "@/components/startups/FounderProfileSection";
import { SourceAttribution } from "@/components/startups/SourceAttribution";

const FIXED_TEST_RECIPIENT = "naajissiddiqui123@gmail.com";

interface DraftRecord {
  _id: string;
  founderId: string;
  targetFounderEmail?: string | null;
  style: "professional" | "concise" | "warm";
  desiredRole: string;
  subject: string;
  body: string;
  personalisationAngle: string;
  personalisationReason: string;
  candidateFactsUsed?: string[];
  companyFactsUsed?: string[];
  generationMethod: "ai" | "template_fallback";
  modelUsed: string | null;
  status: string;
}

interface StartupDetailResponse {
  startup: {
    _id: string;
    name: string;
    slug: string;
    description: string;
    industry: string;
    website: string;
    location: string;
    fundingStage: string | null;
    foundedYear: number | null;
    technologies: string[];
    targetRoles: string[];
    companySize: string | null;
    verifiedFacts: string[];
    sourceUrls: string[];
    lastResearchedAt: string;
    isSaved: boolean;
  };
  founders: FounderProfileItem[];
  match: {
    totalScore: number;
    summaryReason: string;
    breakdown: MatchFactorItem[];
    missingDataHints: string[];
  };
  drafts: DraftRecord[];
  candidate: {
    email: string;
    fullName: string;
    desiredRoles: string[];
    skills?: string[];
    projects?: Array<{
      title: string;
      technologies: string[];
    }>;
    profileCompletion: number;
  };
  capabilities: {
    groqConfigured: boolean;
    smtpConfigured: boolean;
  };
}

export default function StartupDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [data, setData] = useState<StartupDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedFounderId, setSelectedFounderId] = useState<string>("");
  const [selectedFounderEmail, setSelectedFounderEmail] = useState<string>("");
  const [copiedComposerEmail, setCopiedComposerEmail] = useState<string | null>(null);
  const [desiredRole, setDesiredRole] = useState<string>("");

  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [savedBaseline, setSavedBaseline] = useState<{ subject: string; body: string }>({
    subject: "",
    body: "",
  });

  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const [pendingRegenerateMode, setPendingRegenerateMode] = useState<boolean>(true);
  const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
  const [sendErrorMessage, setSendErrorMessage] = useState<string | null>(null);
  const [togglingSave, setTogglingSave] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/startups/${slug}`);
        if (!res.ok) throw new Error("Startup not found");
        const json = (await res.json()) as StartupDetailResponse;
        if (!active) return;

        setData(json);
        const defaultFounder = json.founders[0]?._id ?? "";
        const defaultRole =
          json.candidate.desiredRoles[0] || json.startup.targetRoles[0] || "Software Engineer";
        setSelectedFounderId(defaultFounder);
        setDesiredRole(defaultRole);

        if (json.drafts.length > 0) {
          const latest = json.drafts[0];
          const matchedFounder = json.founders.find((f) => f._id === latest.founderId);
          const matchedEmails = matchedFounder ? getFounderEmails(matchedFounder) : [];
          setActiveDraftId(latest._id);
          setSelectedFounderId(latest.founderId);
          setSelectedFounderEmail(latest.targetFounderEmail ?? matchedEmails[0] ?? "");
          setDesiredRole(latest.desiredRole);
          setSubject(latest.subject);
          setBody(latest.body);
          setSavedBaseline({ subject: latest.subject, body: latest.body });
        } else {
          const initialEmails = json.founders[0] ? getFounderEmails(json.founders[0]) : [];
          setSelectedFounderEmail(initialEmails[0] ?? "");
        }
      } catch {
        toast.error("Unable to load startup profile.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (slug) load();
    return () => {
      active = false;
    };
  }, [slug]);

  async function handleToggleSave() {
    if (!data) return;
    setTogglingSave(true);
    try {
      const method = data.startup.isSaved ? "DELETE" : "POST";
      const res = await fetch(`/api/startups/${data.startup.slug}/save`, { method });
      if (!res.ok) throw new Error("Failed");
      setData({
        ...data,
        startup: { ...data.startup, isSaved: !data.startup.isSaved },
      });
      toast.success(data.startup.isSaved ? "Removed from saved" : "Saved startup");
    } catch {
      toast.error("Could not update bookmark.");
    } finally {
      setTogglingSave(false);
    }
  }

  function handleFounderChange(nextFounderId: string) {
    setSelectedFounderId(nextFounderId);
    const nextFounder = data?.founders.find((f) => f._id === nextFounderId);
    const nextEmails = nextFounder ? getFounderEmails(nextFounder) : [];
    setSelectedFounderEmail(nextEmails[0] ?? "");
  }

  const hasManualEdits =
    (subject.length > 0 || body.length > 0) &&
    (subject !== savedBaseline.subject || body !== savedBaseline.body);

  function requestGenerateEmail(isRegenerate: boolean) {
    if (hasManualEdits) {
      setPendingRegenerateMode(isRegenerate);
      setConfirmRegenerateOpen(true);
      return;
    }
    void handleGenerateEmail(isRegenerate);
  }

  async function handleGenerateEmail(isRegenerate = false) {
    if (!data || !selectedFounderId) {
      toast.error("Please select a founder first.");
      return;
    }
    setConfirmRegenerateOpen(false);
    setGenerating(true);

    try {
      const res = await fetch("/api/emails/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startupId: data.startup._id,
          founderId: selectedFounderId,
          targetFounderEmail: selectedFounderEmail || null,
          desiredRole: desiredRole || "Software Engineer",
          style: "professional",
          saveDraft: true,
          ...(isRegenerate && activeDraftId ? { draftId: activeDraftId } : {}),
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        generated?: {
          subject: string;
          body: string;
          personalisationAngle: string;
          personalisationReason: string;
          candidateFactsUsed?: string[];
          companyFactsUsed?: string[];
          generationMethod: "ai" | "template_fallback";
          modelUsed: string | null;
          fallbackReason?: string;
        };
        draft?: DraftRecord | null;
      };

      if (!res.ok || !json.generated) {
        toast.error(json.error || "Failed to generate email.");
        return;
      }

      setSubject(json.generated.subject);
      setBody(json.generated.body);
      setSavedBaseline({
        subject: json.generated.subject,
        body: json.generated.body,
      });
      if (json.draft) {
        setActiveDraftId(json.draft._id);
        if (json.draft.targetFounderEmail !== undefined) {
          setSelectedFounderEmail(json.draft.targetFounderEmail ?? "");
        }
      }

      toast.success("Email draft generated");
    } catch {
      toast.error("Network error generating email.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdits(newStatus?: "draft" | "ready_to_test") {
    if (!data || !selectedFounderId || !subject.trim() || !body.trim()) {
      toast.error("Generate or enter a subject and body before saving.");
      return;
    }
    setSavingDraft(true);
    try {
      if (activeDraftId) {
        const res = await fetch(`/api/outreach/${activeDraftId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetFounderEmail: selectedFounderEmail || null,
            subject,
            body,
            desiredRole,
            ...(newStatus ? { status: newStatus } : {}),
          }),
        });
        if (!res.ok) throw new Error("Failed");
      } else {
        const res = await fetch("/api/outreach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            startupId: data.startup._id,
            founderId: selectedFounderId,
            targetFounderEmail: selectedFounderEmail || null,
            style: "professional",
            desiredRole: desiredRole || "Software Engineer",
            subject,
            body,
            personalisationAngle: "Custom outreach draft",
            personalisationReason: "Saved from composer.",
            generationMethod: "template_fallback",
            modelUsed: null,
            status: newStatus ?? "draft",
          }),
        });
        const json = (await res.json()) as { draft?: DraftRecord };
        if (!res.ok || !json.draft) throw new Error("Failed");
        setActiveDraftId(json.draft._id);
      }
      setSavedBaseline({ subject, body });
      toast.success("Draft saved to Outreach Tracker");
    } catch {
      toast.error("Could not save draft.");
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleTestSend() {
    if (!data || sendingTest) return;
    if (!activeDraftId) {
      toast.error("Save or generate a draft first before sending.");
      return;
    }
    setSendingTest(true);
    setSendSuccessMessage(null);
    setSendErrorMessage(null);

    try {
      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: activeDraftId,
          subject,
          body,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        code?: string;
        result?: {
          deliveredToSmtp: boolean;
          recipient: string;
          messageId: string | null;
          note: string;
        };
      };

      if (!res.ok || !json.result) {
        const errMsg = json.error || "Failed to send email.";
        setSendErrorMessage(errMsg);
        toast.error(errMsg);
        setConfirmSendOpen(false);
        return;
      }

      setSendSuccessMessage(`Email sent to ${json.result.recipient}.`);
      toast.success(`Email sent to ${json.result.recipient}`);
      setConfirmSendOpen(false);
    } catch {
      const errMsg = "Network error while contacting the email send endpoint.";
      setSendErrorMessage(errMsg);
      toast.error(errMsg);
      setConfirmSendOpen(false);
    } finally {
      setSendingTest(false);
    }
  }

  async function handleCopy() {
    if (!subject && !body) return;
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    toast.success("Email copied to clipboard");
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="border border-neutral-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-neutral-900">Startup not found.</p>
        <Button variant="outline" size="sm" className="mt-4" asChild>
          <Link href="/startups">Back to Discover</Link>
        </Button>
      </div>
    );
  }

  const { startup, founders, match, candidate } = data;
  const activeFounder = founders.find((f) => f._id === selectedFounderId) ?? founders[0];
  const activeFounderEmails = activeFounder ? getFounderEmails(activeFounder) : [];

  const matchedSkillSet = new Set(
    [
      ...(candidate.skills ?? []),
      ...(match.breakdown.find((f) => f.key === "skillOverlap")?.matchedItems ?? []),
    ].map((s) => s.trim().toLowerCase())
  );

  const metaParts = [
    startup.location,
    startup.industry,
    startup.foundedYear ? `Founded ${startup.foundedYear}` : null,
    startup.fundingStage,
    startup.companySize ? `${startup.companySize} employees` : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <div className="motion-enter space-y-8">
      <div>
        <Link
          href="/startups"
          className="group inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors duration-150 hover:text-neutral-950"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5" />
          Discover Startups
        </Link>
      </div>

      {/* A. Company Overview */}
      <section aria-labelledby="company-overview-heading" className="space-y-4 border-b border-neutral-200 pb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-1.5">
            <h1
              id="company-overview-heading"
              className="font-serif text-3xl font-normal tracking-tight text-neutral-950 sm:text-4xl"
            >
              {startup.name}
            </h1>
            <p className="text-xs text-neutral-500">{metaParts.join(" · ")}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant={startup.isSaved ? "secondary" : "outline"}
              size="sm"
              onClick={handleToggleSave}
              disabled={togglingSave}
            >
              <Bookmark
                className={cn(
                  "h-3.5 w-3.5 transition-[color,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  startup.isSaved ? "scale-105 fill-neutral-950 text-neutral-950" : ""
                )}
              />
              {startup.isSaved ? "Saved" : "Save"}
            </Button>
            <Button variant="outline" size="sm" asChild className="group">
              <a href={startup.website} target="_blank" rel="noopener noreferrer">
                Website
                <ExternalLink className="h-3.5 w-3.5 transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </Button>
          </div>
        </div>

        <p className="max-w-3xl text-sm leading-relaxed text-neutral-700">{startup.description}</p>
      </section>

      {/* B. Relevant Technologies */}
      <section aria-labelledby="tech-heading" className="space-y-2.5 border-b border-neutral-200 pb-6">
        <h2
          id="tech-heading"
          className="text-xs font-medium uppercase tracking-wider text-neutral-500"
        >
          Relevant technologies
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {startup.technologies.map((tech) => {
            const isMatch = matchedSkillSet.has(tech.trim().toLowerCase());
            return (
              <span
                key={tech}
                className={cn(
                  "rounded-sm border px-2 py-0.5 text-xs",
                  isMatch
                    ? "border-neutral-900 bg-neutral-900 font-medium text-white"
                    : "border-neutral-200 bg-white text-neutral-700"
                )}
              >
                {tech}
              </span>
            );
          })}
        </div>
      </section>

      {/* C. Why This Company Matches */}
      <MatchSummary
        startupName={startup.name}
        startupTechnologies={startup.technologies}
        totalScore={match.totalScore}
        summaryReason={match.summaryReason}
        breakdown={match.breakdown}
        missingDataHints={match.missingDataHints}
        candidate={{
          skills: candidate.skills,
          projects: candidate.projects,
        }}
      />

      {/* D. Founders & Outreach Composer */}
      <section className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Founders ({founders.length})
          </h2>
          <FounderProfileSection
            founders={founders}
            startupName={startup.name}
            selectedFounderId={activeFounder?._id}
          />
        </div>

        {/* Email Composer (no header block, no style selector, single-line truncated founder select) */}
        <div className="lg:col-span-7">
          <div className="space-y-4 border border-neutral-200 bg-white p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label>Founder</Label>
                <Select value={selectedFounderId} onValueChange={handleFounderChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select founder" />
                  </SelectTrigger>
                  <SelectContent>
                    {founders.map((f) => (
                      <SelectItem key={f._id} value={f._id}>
                        {f.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label>Desired Role</Label>
                <Input
                  value={desiredRole}
                  onChange={(e) => setDesiredRole(e.target.value)}
                  placeholder="e.g. Backend Engineer"
                />
              </div>
            </div>

            {activeFounderEmails.length === 1 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className="font-medium text-neutral-700">Founder email:</span>
                <span className="min-w-0 break-all text-neutral-900 select-all">
                  {activeFounderEmails[0]}
                </span>
                <button
                  type="button"
                  aria-label={`Copy ${activeFounderEmails[0]}`}
                  onClick={() => {
                    navigator.clipboard.writeText(activeFounderEmails[0]);
                    setCopiedComposerEmail(activeFounderEmails[0]);
                    toast.success("Copied");
                    window.setTimeout(() => {
                      setCopiedComposerEmail((curr) =>
                        curr === activeFounderEmails[0] ? null : curr
                      );
                    }, 1800);
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center text-neutral-400 transition-colors hover:text-neutral-950"
                >
                  {copiedComposerEmail === activeFounderEmails[0] ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            )}

            {activeFounderEmails.length > 1 && (
              <div className="space-y-1.5">
                <Label>Founder Email</Label>
                <div className="flex items-center gap-2">
                  <Select value={selectedFounderEmail} onValueChange={setSelectedFounderEmail}>
                    <SelectTrigger className="text-xs">
                      <SelectValue placeholder="Select founder email" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeFounderEmails.map((email) => (
                        <SelectItem key={email} value={email} className="text-xs">
                          {email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedFounderEmail && (
                    <button
                      type="button"
                      aria-label={`Copy ${selectedFounderEmail}`}
                      onClick={() => {
                        navigator.clipboard.writeText(selectedFounderEmail);
                        setCopiedComposerEmail(selectedFounderEmail);
                        toast.success("Copied");
                        window.setTimeout(() => {
                          setCopiedComposerEmail((curr) =>
                            curr === selectedFounderEmail ? null : curr
                          );
                        }, 1800);
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center p-1.5 text-neutral-400 transition-colors hover:text-neutral-950"
                    >
                      {copiedComposerEmail === selectedFounderEmail ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => requestGenerateEmail(false)}
                disabled={generating}
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Generate Email
              </Button>
              {activeDraftId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => requestGenerateEmail(true)}
                  disabled={generating}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerate
                </Button>
              )}
            </div>

            <div
              className={cn(
                "space-y-4 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                generating ? "opacity-60" : "opacity-100"
              )}
            >
              <div className="space-y-1.5">
                <Label htmlFor="email-subject">Subject</Label>
                <Input
                  id="email-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Click Generate Email or write your own subject..."
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="email-body">Email Body</Label>
                  {body.trim().length > 0 && (
                    <span className="text-xs text-neutral-500 tabular-nums">
                      {body.trim().split(/\s+/).filter(Boolean).length} words
                    </span>
                  )}
                </div>
                <Textarea
                  id="email-body"
                  rows={12}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Generated email will appear here for review and editing..."
                  className="leading-relaxed"
                />
              </div>
            </div>

            {sendSuccessMessage && (
              <div className="motion-enter rounded-sm border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                {sendSuccessMessage}
              </div>
            )}

            {sendErrorMessage && (
              <div className="motion-enter flex flex-col justify-between gap-2 rounded-sm border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-800 sm:flex-row sm:items-center">
                <div>{sendErrorMessage}</div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  className="shrink-0 bg-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Email Instead
                </Button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSaveEdits("draft")}
                disabled={savingDraft || !subject || !body}
              >
                {savingDraft && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Draft
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleCopy}
                disabled={!subject && !body}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Email
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setSendErrorMessage(null);
                  setSendSuccessMessage(null);
                  setConfirmSendOpen(true);
                }}
                disabled={sendingTest || !activeDraftId || !subject.trim() || !body.trim()}
              >
                {sendingTest ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Send Email
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* E. Research Sources */}
      <SourceAttribution
        sourceUrls={startup.sourceUrls}
        lastResearchedAt={startup.lastResearchedAt}
        notes={startup.verifiedFacts}
      />

      {/* Confirmation Dialog before sending email */}
      <Dialog open={confirmSendOpen} onOpenChange={(open) => !sendingTest && setConfirmSendOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Email</DialogTitle>
            <DialogDescription>
              Send this draft to {FIXED_TEST_RECIPIENT} for {activeFounder?.fullName || "the founder"}?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1 border border-neutral-200 bg-neutral-50 p-3">
              <p>
                <strong>Recipient:</strong> {FIXED_TEST_RECIPIENT}
              </p>
              <p>
                <strong>Founder:</strong> {activeFounder?.fullName} ({startup.name})
              </p>
              <p>
                <strong>Subject:</strong> {subject}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmSendOpen(false)}
                disabled={sendingTest}
              >
                Cancel
              </Button>
              <Button type="button" onClick={handleTestSend} disabled={sendingTest}>
                {sendingTest ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sendingTest ? "Sending..." : "Confirm & Send"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog before overwriting manual email edits */}
      <Dialog
        open={confirmRegenerateOpen}
        onOpenChange={(open) => !generating && setConfirmRegenerateOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace your manual edits?</DialogTitle>
            <DialogDescription>
              You have manually edited the subject or body of this email. Regenerating will replace your current edits with a newly generated draft.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRegenerateOpen(false)}
              disabled={generating}
            >
              Keep My Edits
            </Button>
            <Button
              type="button"
              onClick={() => void handleGenerateEmail(pendingRegenerateMode)}
              disabled={generating}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace &amp; Regenerate
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
