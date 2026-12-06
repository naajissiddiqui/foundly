"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Calendar,
  Compass,
  Copy,
  Edit3,
  History,
  Loader2,
  Send,
  Trash2,
} from "lucide-react";
import {
  cn,
  formatActivityEvent,
  formatEditorialDate,
  formatEditorialDateTime,
} from "@/lib/utils";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";

type OutreachStatus =
  | "draft"
  | "ready_to_test"
  | "test_sent"
  | "replied"
  | "follow_up_due"
  | "archived";

interface PopulatedDraft {
  _id: string;
  startupId: {
    _id: string;
    name: string;
    slug: string;
    industry: string;
    location: string;
  };
  founderId: {
    _id: string;
    fullName: string;
    designation: string;
    emails?: string[];
    publicEmail?: string | null;
    emailStatus: string;
  };
  targetFounderEmail?: string | null;
  style: "professional" | "concise" | "warm";
  desiredRole: string;
  subject: string;
  body: string;
  personalisationAngle: string;
  personalisationReason: string;
  generationMethod: "ai" | "template_fallback";
  modelUsed: string | null;
  status: OutreachStatus;
  notes: string;
  followUpDate: string | null;
  lastTestSentAt: string | null;
  testSendMode: "smtp" | "local_simulation" | null;
  lastTestRecipient?: string | null;
  smtpSendStatus?: "accepted" | "failed" | null;
  lastSendError?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ActivityRecord {
  _id: string;
  action: string;
  details: string;
  createdAt: string;
  startupId?: { name: string; slug: string } | null;
  founderId?: { fullName: string } | null;
}

interface OutreachApiResponse {
  drafts: PopulatedDraft[];
  counts: Record<string, number>;
  activities: ActivityRecord[];
  userEmail: string;
  smtpConfigured: boolean;
}

const FIXED_TEST_RECIPIENT = "naajissiddiqui123@gmail.com";

const STATUS_LABELS: Record<OutreachStatus, string> = {
  draft: "Draft",
  ready_to_test: "Ready to send",
  test_sent: "Sent",
  replied: "Replied (manual)",
  follow_up_due: "Follow-up due",
  archived: "Archived",
};

function getStatusTone(status: OutreachStatus): string {
  switch (status) {
    case "replied":
      return "text-emerald-700";
    case "follow_up_due":
      return "text-amber-700";
    case "test_sent":
    case "ready_to_test":
      return "text-neutral-950";
    default:
      return "text-neutral-500";
  }
}

export default function OutreachPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [data, setData] = useState<OutreachApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [editingDraft, setEditingDraft] = useState<PopulatedDraft | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editTargetEmail, setEditTargetEmail] = useState<string>("");
  const [editStatus, setEditStatus] = useState<OutreachStatus>("draft");
  const [editNotes, setEditNotes] = useState("");
  const [editFollowUp, setEditFollowUp] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmModalSend, setConfirmModalSend] = useState(false);
  const [modalSendError, setModalSendError] = useState<string | null>(null);

  const [historyDraft, setHistoryDraft] = useState<PopulatedDraft | null>(null);
  const [historyItems, setHistoryItems] = useState<ActivityRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadOutreach = useCallback(async () => {
    try {
      const res = await fetch(`/api/outreach?status=${statusFilter}`);
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as OutreachApiResponse;
      setData(json);
    } catch {
      toast.error("Unable to load outreach tracker.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    fetch(`/api/outreach?status=${statusFilter}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.json() as Promise<OutreachApiResponse>;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) toast.error("Unable to load outreach tracker.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter]);

  function openEditDialog(draft: PopulatedDraft) {
    const founderEmails =
      draft.founderId?.emails && draft.founderId.emails.length > 0
        ? draft.founderId.emails
        : draft.founderId?.publicEmail
          ? [draft.founderId.publicEmail]
          : [];
    setEditingDraft(draft);
    setEditSubject(draft.subject);
    setEditBody(draft.body);
    setEditTargetEmail(draft.targetFounderEmail ?? founderEmails[0] ?? "");
    setEditStatus(draft.status);
    setEditNotes(draft.notes || "");
    setEditFollowUp(
      draft.followUpDate ? new Date(draft.followUpDate).toISOString().slice(0, 10) : ""
    );
    setConfirmModalSend(false);
    setModalSendError(null);
  }

  async function saveDraftChanges() {
    if (!editingDraft) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/outreach/${editingDraft._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: editSubject,
          body: editBody,
          targetFounderEmail: editTargetEmail || null,
          status: editStatus,
          notes: editNotes,
          followUpDate: editFollowUp ? new Date(`${editFollowUp}T09:00:00.000Z`).toISOString() : null,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      toast.success("Outreach draft updated");
      setEditingDraft(null);
      await loadOutreach();
    } catch {
      toast.error("Could not update draft.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleQuickStatusChange(draftId: string, newStatus: OutreachStatus) {
    try {
      const res = await fetch(`/api/outreach/${draftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed");
      toast.success(`Status updated to ${STATUS_LABELS[newStatus]}`);
      await loadOutreach();
    } catch {
      toast.error("Failed to update status.");
    }
  }

  async function handleDeleteDraft(draftId: string) {
    try {
      const res = await fetch(`/api/outreach/${draftId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Draft deleted");
      await loadOutreach();
    } catch {
      toast.error("Could not delete draft.");
    }
  }

  async function handleTestSendFromModal() {
    if (!editingDraft || !data || sendingTest) return;
    setSendingTest(true);
    setModalSendError(null);
    try {
      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: editingDraft._id,
          subject: editSubject,
          body: editBody,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        result?: { deliveredToSmtp: boolean; recipient: string; note: string };
      };
      if (!res.ok || !json.result) {
        const errMsg = json.error || "Send failed.";
        setModalSendError(errMsg);
        setConfirmModalSend(false);
        toast.error(errMsg);
        await loadOutreach();
        return;
      }
      toast.success(`Email sent to ${json.result.recipient}`);
      setConfirmModalSend(false);
      setEditingDraft(null);
      await loadOutreach();
    } catch {
      const errMsg = "Network error while sending.";
      setModalSendError(errMsg);
      setConfirmModalSend(false);
      toast.error(errMsg);
    } finally {
      setSendingTest(false);
    }
  }

  async function openHistory(draft: PopulatedDraft) {
    setHistoryDraft(draft);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/outreach/${draft._id}`);
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as { activities: ActivityRecord[] };
      setHistoryItems(json.activities || []);
    } catch {
      toast.error("Could not load activity log.");
    } finally {
      setLoadingHistory(false);
    }
  }

  return (
    <div className="motion-enter space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-normal tracking-tight text-neutral-950">
            Outreach Tracker
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage generated drafts, sent emails, private notes, and manual follow-up reminders.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild className="shrink-0">
          <Link href="/startups">
            <Compass className="h-3.5 w-3.5" />
            Discover Startups
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="drafts" className="w-full">
        <TabsList>
          <TabsTrigger value="drafts">Drafts ({data?.counts.all ?? 0})</TabsTrigger>
          <TabsTrigger value="activity">Activity Log</TabsTrigger>
        </TabsList>

        <TabsContent value="drafts" className="space-y-4 pt-4">
          {/* Status filter strip */}
          <div className="flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3">
            {[
              { key: "all", label: "All" },
              { key: "draft", label: "Draft" },
              { key: "test_sent", label: "Sent" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setStatusFilter(item.key);
                }}
                className={cn(
                  "rounded-sm border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                  statusFilter === item.key
                    ? "border-neutral-950 bg-neutral-950 font-medium text-white"
                    : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                )}
              >
                {item.label} ({data?.counts[item.key] ?? 0})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
              <div className="p-5">
                <Skeleton className="h-16 w-full" />
              </div>
              <div className="p-5">
                <Skeleton className="h-16 w-full" />
              </div>
            </div>
          ) : !data || data.drafts.length === 0 ? (
            <div className="flex flex-col items-center justify-center border border-neutral-200 bg-white px-6 py-14 text-center">
              <Send className="h-5 w-5 text-neutral-400" />
              <h2 className="mt-3 text-sm font-semibold text-neutral-950">
                No outreach drafts here yet
              </h2>
              <p className="mt-1 max-w-md text-xs text-neutral-500">
                Open any startup profile, pick a founder, and generate a personalized cold email to track it here.
              </p>
              <Button variant="outline" size="sm" className="mt-4" asChild>
                <Link href="/startups">Browse Indian Startups</Link>
              </Button>
            </div>
          ) : (
            <div className="motion-fade divide-y divide-neutral-200 border border-neutral-200 bg-white">
              {data.drafts.map((draft) => (
                <div
                  key={draft._id}
                  className="flex flex-col justify-between gap-4 p-5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#faf9f6] lg:flex-row lg:items-start"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <Link
                        href={`/startups/${draft.startupId?.slug || ""}`}
                        className="text-[15px] font-semibold tracking-tight text-neutral-950 hover:underline underline-offset-4"
                      >
                        {draft.startupId?.name || "Startup"}
                      </Link>
                      <span className="text-xs text-neutral-500">
                        {draft.founderId?.fullName || "Founder"} · {draft.founderId?.designation}
                      </span>
                      <span className={cn("text-xs font-medium", getStatusTone(draft.status))}>
                        · {STATUS_LABELS[draft.status]}
                      </span>
                      {draft.smtpSendStatus === "accepted" && (
                        <span className="text-[11px] font-medium text-emerald-700">
                          · Sent ({draft.lastTestRecipient || FIXED_TEST_RECIPIENT})
                        </span>
                      )}
                      {draft.smtpSendStatus === "failed" && (
                        <span className="text-[11px] font-medium text-red-700">· Send failed</span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-neutral-900">{draft.subject}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                      <span>Role: {draft.desiredRole}</span>
                      {draft.targetFounderEmail && (
                        <span className="text-neutral-700">
                          {draft.targetFounderEmail}
                        </span>
                      )}
                      <span>Drafted {formatEditorialDate(draft.createdAt)}</span>
                      {draft.lastTestSentAt && (
                        <span>Sent {formatEditorialDate(draft.lastTestSentAt)}</span>
                      )}
                      {draft.followUpDate && (
                        <span className="inline-flex items-center gap-1 font-medium text-neutral-800">
                          <Calendar className="h-3 w-3" />
                          Follow-up {formatEditorialDate(draft.followUpDate)}
                        </span>
                      )}
                    </div>

                    {draft.notes && (
                      <p className="border-l-2 border-neutral-200 pl-2.5 text-xs text-neutral-600">
                        {draft.notes}
                      </p>
                    )}
                    {draft.lastSendError && (
                      <p className="rounded-sm border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs text-red-700">
                        <strong>Send error:</strong> {draft.lastSendError}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Select
                      value={draft.status}
                      onValueChange={(v: OutreachStatus) => handleQuickStatusChange(draft._id, v)}
                    >
                      <SelectTrigger className="h-8 w-40 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(STATUS_LABELS).map(([k, label]) => (
                          <SelectItem key={k} value={k}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button variant="outline" size="sm" onClick={() => openEditDialog(draft)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit / Send
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openHistory(draft)}>
                      <History className="h-3.5 w-3.5" />
                      History
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteDraft(draft._id)}
                      aria-label="Delete draft"
                      className="h-8 w-8"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-neutral-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="activity" className="pt-4">
          <div className="border border-neutral-200 bg-white">
            <div className="border-b border-neutral-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-neutral-950">Recent Outreach Activity</h2>
              <p className="text-xs text-neutral-500">
                Chronological ledger of drafts, edits, status updates, and sent emails.
              </p>
            </div>
            <div className="p-5">
              {!data || data.activities.length === 0 ? (
                <p className="text-xs text-neutral-500">No outreach activity logged yet.</p>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {data.activities.map((act) => (
                    <div
                      key={act._id}
                      className="flex flex-col justify-between gap-1 py-3 text-xs first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div>
                        <span className="font-medium text-neutral-950">
                          {act.startupId?.name || "Startup"} · {act.founderId?.fullName || "Founder"}
                        </span>
                        <p className="mt-0.5 text-neutral-600">
                          {formatActivityEvent(act.action, act.details, {
                            founderName: act.founderId?.fullName,
                            startupName: act.startupId?.name,
                          })}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-neutral-400">
                        {formatEditorialDateTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit & Send Dialog */}
      <Dialog open={Boolean(editingDraft)} onOpenChange={(open) => !open && setEditingDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit Outreach · {editingDraft?.founderId?.fullName} ({editingDraft?.startupId?.name})
            </DialogTitle>
            <DialogDescription>
              Edit subject, body, notes, or follow-up reminder, or send to {FIXED_TEST_RECIPIENT}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {(() => {
              const founderEmails =
                editingDraft?.founderId?.emails && editingDraft.founderId.emails.length > 0
                  ? editingDraft.founderId.emails
                  : editingDraft?.founderId?.publicEmail
                    ? [editingDraft.founderId.publicEmail]
                    : [];
              if (founderEmails.length === 0) return null;
              if (founderEmails.length === 1) {
                return (
                  <p className="text-xs text-neutral-600">
                    <span className="font-medium text-neutral-800">Founder email: </span>
                    <span className="text-neutral-900 select-all">{founderEmails[0]}</span>
                  </p>
                );
              }
              return (
                <div className="space-y-1.5">
                  <Label>Founder Email</Label>
                  <Select value={editTargetEmail} onValueChange={setEditTargetEmail}>
                    <SelectTrigger className="text-xs">
                      <SelectValue placeholder="Select founder email" />
                    </SelectTrigger>
                    <SelectContent>
                      {founderEmails.map((email) => (
                        <SelectItem key={email} value={email} className="text-xs">
                          {email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })()}
            <div className="space-y-1.5">
              <Label>Subject</Label>
              <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Body</Label>
              <Textarea rows={8} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={editStatus}
                  onValueChange={(v: OutreachStatus) => setEditStatus(v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Follow-up Reminder Date</Label>
                <Input
                  type="date"
                  value={editFollowUp}
                  onChange={(e) => setEditFollowUp(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Private Notes</Label>
              <Textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Notes on angle, LinkedIn connection, or next step..."
              />
            </div>

            {modalSendError && (
              <div className="rounded-sm border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700">
                <strong>Send failed:</strong> {modalSendError} — you can use Copy instead.
              </div>
            )}

            {confirmModalSend && (
              <div className="space-y-2 rounded-sm border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <p>
                  Confirm sending email to <strong>{FIXED_TEST_RECIPIENT}</strong>?
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleTestSendFromModal}
                    disabled={sendingTest}
                  >
                    {sendingTest && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Confirm &amp; Send
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmModalSend(false)}
                    disabled={sendingTest}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(`Subject: ${editSubject}\n\n${editBody}`);
                    toast.success("Copied to clipboard");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Email
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setModalSendError(null);
                    setConfirmModalSend(true);
                  }}
                  disabled={sendingTest}
                >
                  {sendingTest ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Send Email
                </Button>
              </div>

              <Button type="button" onClick={saveDraftChanges} disabled={savingEdit}>
                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={Boolean(historyDraft)} onOpenChange={(open) => !open && setHistoryDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Activity History · {historyDraft?.startupId?.name}
            </DialogTitle>
            <DialogDescription>
              Audit log for outreach with {historyDraft?.founderId?.fullName}.
            </DialogDescription>
          </DialogHeader>
          {loadingHistory ? (
            <Skeleton className="h-32 w-full" />
          ) : historyItems.length === 0 ? (
            <p className="text-sm text-neutral-500">No logged actions for this draft yet.</p>
          ) : (
            <div className="max-h-80 divide-y divide-neutral-100 overflow-y-auto">
              {historyItems.map((item) => (
                <div key={item._id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                  <p className="font-medium text-neutral-900">
                    {formatActivityEvent(item.action, item.details)}
                  </p>
                  {item.action === "test_email_failed" && item.details && (
                    <p className="mt-1 rounded-sm border border-neutral-200 bg-neutral-50 px-2 py-1 text-[11px] text-neutral-600">
                      {item.details}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    {formatEditorialDateTime(item.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
