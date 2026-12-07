"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  UploadCloud,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  toEducationFormRow,
  toEducationPayload,
  validateEducationRow,
  type EducationFormRow,
} from "@/lib/education-helpers";
import type { IEducationEntry } from "@/models/CandidateProfile";

interface ExperienceItem {
  company: string;
  role: string;
  duration?: string | null;
  description?: string | null;
}

interface ProjectItem {
  title: string;
  description: string;
  technologies: string[];
  url?: string | null;
}

interface ProfileState {
  fullName: string;
  email: string;
  location: string;
  linkedinUrl: string;
  portfolioUrl: string;
  headline: string;
  bio: string;
  education: EducationFormRow[];
  skills: string[];
  internships: ExperienceItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  achievements: string[];
  desiredRoles: string[];
  preferredIndustries: string[];
  preferredLocations: string[];
  workMode: "remote" | "hybrid" | "onsite" | "any";
  preferredStages: string[];
  resumeFileName?: string | null;
  profileCompletion?: number;
}

const INDUSTRY_OPTIONS = [
  "Artificial Intelligence",
  "Robotics & Artificial Intelligence",
  "Developer Tools",
  "Fintech",
  "SaaS",
  "Healthtech",
  "Enterprise Technology",
  "E-commerce",
  "Edtech",
];

const LOCATION_OPTIONS = [
  "Bengaluru, India",
  "Mumbai, India",
  "Gurugram, India",
  "Hyderabad, India",
  "Chennai, India",
  "Noida, India",
  "Remote",
];

const STAGE_OPTIONS = ["Seed", "Series A", "Series B", "Series C", "Late Stage", "Bootstrapped"];

const ROLE_SUGGESTIONS = [
  "Full Stack Engineer",
  "Backend Engineer",
  "Frontend Engineer",
  "Machine Learning Engineer",
  "AI Engineer",
  "Product Manager",
  "Data Scientist",
  "Mobile Engineer",
  "Founding Engineer",
  "Developer Advocate",
];

const STEPS = [
  { id: 1, title: "Resume & Personal Info" },
  { id: 2, title: "Education & Skills" },
  { id: 3, title: "Experience & Projects" },
  { id: 4, title: "Career Preferences" },
];

export function ProfileWizard({ mode }: { mode: "onboarding" | "profile" }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [parsingResume, setParsingResume] = useState(false);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);

  const [skillInput, setSkillInput] = useState("");
  const [roleInput, setRoleInput] = useState("");
  const [achievementInput, setAchievementInput] = useState("");

  const [form, setForm] = useState<ProfileState>({
    fullName: "",
    email: "",
    location: "",
    linkedinUrl: "",
    portfolioUrl: "",
    headline: "",
    bio: "",
    education: [],
    skills: [],
    internships: [],
    experience: [],
    projects: [],
    achievements: [],
    desiredRoles: [],
    preferredIndustries: [],
    preferredLocations: [],
    workMode: "any",
    preferredStages: [],
    resumeFileName: null,
    profileCompletion: 0,
  });

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile");
        if (!res.ok) throw new Error("Failed to load profile");
        const data = (await res.json()) as {
          profile: Omit<Partial<ProfileState>, "education"> & {
            education?: IEducationEntry[];
          };
        };
        if (!active || !data.profile) return;
        const p = data.profile;
        setForm({
          fullName: p.fullName || "",
          email: p.email || "",
          location: p.location || "",
          linkedinUrl: p.linkedinUrl || "",
          portfolioUrl: p.portfolioUrl || "",
          headline: p.headline || "",
          bio: p.bio || "",
          education: (p.education || []).map(toEducationFormRow),
          skills: p.skills || [],
          internships: p.internships || [],
          experience: p.experience || [],
          projects: p.projects || [],
          achievements: p.achievements || [],
          desiredRoles: p.desiredRoles || [],
          preferredIndustries: p.preferredIndustries || [],
          preferredLocations: p.preferredLocations || [],
          workMode: p.workMode || "any",
          preferredStages: p.preferredStages || [],
          resumeFileName: p.resumeFileName || null,
          profileCompletion: p.profileCompletion || 0,
        });
      } catch {
        toast.error("Could not load profile details.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Please select a PDF file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("PDF must be under 5 MB.");
      return;
    }

    setParsingResume(true);
    setParseWarnings([]);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/resume/parse", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        error?: string;
        fileName?: string;
        parsed?: {
          fullName: string | null;
          email: string | null;
          location: string | null;
          linkedinUrl: string | null;
          portfolioUrl: string | null;
          skills: string[];
          education: IEducationEntry[];
          internships: ExperienceItem[];
          experience: ExperienceItem[];
          projects: ProjectItem[];
          achievements: string[];
          warnings: string[];
        };
      };

      if (!res.ok || !data.parsed) {
        toast.error(data.error || "Failed to parse resume.");
        return;
      }

      const parsed = data.parsed;
      setParseWarnings(parsed.warnings || []);

      const hasNewWork = parsed.internships.length > 0 || parsed.experience.length > 0;
      const parsedEducationRows = (parsed.education || []).map(toEducationFormRow);
      setForm((prev) => ({
        ...prev,
        resumeFileName: data.fileName || file.name,
        fullName: prev.fullName || parsed.fullName || "",
        location: prev.location || parsed.location || "",
        linkedinUrl: prev.linkedinUrl || parsed.linkedinUrl || "",
        portfolioUrl: prev.portfolioUrl || parsed.portfolioUrl || "",
        skills: Array.from(new Set([...prev.skills, ...parsed.skills])),
        education: parsedEducationRows.length > 0 ? parsedEducationRows : prev.education,
        internships: hasNewWork ? parsed.internships : prev.internships,
        experience: hasNewWork ? parsed.experience : prev.experience,
        projects: parsed.projects.length > 0 ? parsed.projects : prev.projects,
        achievements:
          parsed.achievements.length > 0
            ? Array.from(new Set([...prev.achievements, ...parsed.achievements]))
            : prev.achievements,
      }));

      toast.success("Resume parsed! Review and verify the extracted fields below.");
    } catch {
      toast.error("Error uploading resume.");
    } finally {
      setParsingResume(false);
      e.target.value = "";
    }
  }

  function addTag(listKey: "skills" | "desiredRoles" | "achievements", value: string, clear: () => void) {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!form[listKey].some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setForm((prev) => ({ ...prev, [listKey]: [...prev[listKey], trimmed] }));
    }
    clear();
  }

  function toggleArrayOption(
    listKey: "preferredIndustries" | "preferredLocations" | "preferredStages" | "desiredRoles",
    value: string
  ) {
    setForm((prev) => {
      const exists = prev[listKey].includes(value);
      return {
        ...prev,
        [listKey]: exists
          ? prev[listKey].filter((item) => item !== value)
          : [...prev[listKey], value],
      };
    });
  }

  async function saveProfile(redirectAfter = false) {
    if (!form.fullName.trim() || !form.email.trim()) {
      toast.error("Full name and email are required.");
      return;
    }

    for (let idx = 0; idx < form.education.length; idx++) {
      const check = validateEducationRow(form.education[idx]);
      if (!check.isValid) {
        const message =
          check.collegeError ||
          check.degreeError ||
          check.startYearError ||
          check.graduationYearError ||
          check.rangeError ||
          "Please fix invalid education details.";
        toast.error(`Education entry ${idx + 1}: ${message}`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          education: form.education.map(toEducationPayload),
          location: form.location || null,
          linkedinUrl: form.linkedinUrl || null,
          portfolioUrl: form.portfolioUrl || null,
          headline: form.headline || null,
          bio: form.bio || null,
          onboardingCompleted: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        profile?: Omit<Partial<ProfileState>, "education"> & {
          education?: IEducationEntry[];
        };
      };
      if (!res.ok) {
        toast.error(data.error || "Unable to save profile.");
        return;
      }

      if (data.profile) {
        setForm((prev) => ({
          ...prev,
          profileCompletion: data.profile?.profileCompletion ?? prev.profileCompletion,
          education: data.profile?.education
            ? data.profile.education.map(toEducationFormRow)
            : prev.education,
        }));
      }

      toast.success("Profile saved");
      router.refresh();
      if (redirectAfter) {
        router.push("/startups");
      }
    } catch {
      toast.error("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const showSection = (id: number) => mode === "profile" || step === id;

  return (
    <div className="motion-enter space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-normal tracking-tight text-neutral-950">
            {mode === "onboarding" ? "Set up your candidate profile" : "Candidate Profile & Resume"}
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Upload your PDF resume for structured extraction, then review and refine every detail.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-neutral-500 tabular-nums">
            Completion {form.profileCompletion ?? 0}%
          </span>
          {mode === "profile" && (
            <Button size="sm" onClick={() => saveProfile(false)} disabled={saving}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </Button>
          )}
        </div>
      </div>

      {mode === "onboarding" && (
        <div className="grid grid-cols-2 divide-y divide-neutral-200 border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`px-4 py-3 text-left text-xs transition-colors cursor-pointer ${
                step === s.id
                  ? "bg-neutral-950 text-white"
                  : "bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
              }`}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider opacity-75">
                0{s.id}
              </div>
              <div className="mt-0.5 truncate font-medium">{s.title}</div>
            </button>
          ))}
        </div>
      )}

      {/* Step 1: Resume Upload + Personal Info */}
      {showSection(1) && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Resume PDF Parser</CardTitle>
              <CardDescription>
                Upload a selectable-text PDF resume (max 5 MB). Foundly never fabricates fields—review extracted values below.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-neutral-300 bg-[#fafafa] px-6 py-7 text-center transition hover:border-neutral-400 hover:bg-neutral-50">
                {parsingResume ? (
                  <Loader2 className="h-6 w-6 animate-spin text-neutral-700" />
                ) : (
                  <UploadCloud className="h-6 w-6 text-neutral-700" />
                )}
                <span className="mt-2 text-sm font-medium text-neutral-900">
                  {parsingResume ? "Extracting structured data..." : "Click to upload PDF resume"}
                </span>
                <span className="mt-1 text-xs text-neutral-500">
                  PDF only · up to 5 MB · text stays private to your account
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={handleResumeUpload}
                  disabled={parsingResume}
                />
              </label>

              {form.resumeFileName && (
                <div className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
                  <FileText className="h-4 w-4 text-neutral-600" />
                  <span>
                    Latest parsed file: <strong className="text-neutral-900">{form.resumeFileName}</strong>
                  </span>
                </div>
              )}

              {parseWarnings.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <div className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Extraction notes
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {parseWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Basic contact and links included in your outreach context.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name *</Label>
                <Input
                  id="fullName"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Aarav Sharma"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profileEmail">Email *</Label>
                <Input
                  id="profileEmail"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="aarav@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="location">Current city</Label>
                <Input
                  id="location"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Bengaluru, India"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="headline">Headline</Label>
                <Input
                  id="headline"
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                  placeholder="Final-year B.Tech CS student building full-stack & AI apps"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="linkedinUrl">LinkedIn URL</Label>
                <Input
                  id="linkedinUrl"
                  value={form.linkedinUrl}
                  onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                  placeholder="https://linkedin.com/in/your-handle"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="portfolioUrl">GitHub / Portfolio URL</Label>
                <Input
                  id="portfolioUrl"
                  value={form.portfolioUrl}
                  onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })}
                  placeholder="https://github.com/your-handle"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bio">Short summary (optional)</Label>
                <Textarea
                  id="bio"
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Brief 2-3 sentence summary of what you build and what kind of teams excite you."
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 2: Education & Skills */}
      {showSection(2) && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Education</CardTitle>
                <CardDescription>
                  Colleges, degrees, specialisations, start years, and expected or completed graduation years.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    education: [
                      ...prev.education,
                      toEducationFormRow({ college: "", degree: "" }),
                    ],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add education
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {form.education.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  No education entries added yet. Click &ldquo;Add education&rdquo; or upload a PDF resume.
                </p>
              ) : (
                form.education.map((edu, idx) => {
                  const validation = validateEducationRow(edu);
                  const showYearError =
                    validation.startYearError ||
                    validation.graduationYearError ||
                    validation.rangeError;

                  return (
                    <div
                      key={idx}
                      className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50/40 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-neutral-600">
                          Education #{idx + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              education: prev.education.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remove education"
                          className="h-7 w-7"
                        >
                          <Trash2 className="h-4 w-4 text-neutral-500" />
                        </Button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="sm:col-span-2 space-y-1">
                          <Label>College / University *</Label>
                          <Input
                            value={edu.college}
                            onChange={(e) => {
                              const value = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, college: value } : item
                                ),
                              }));
                            }}
                            placeholder="Anjuman-I-Islam's Kalsekar Technical Campus"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label>Degree *</Label>
                          <Input
                            value={edu.degree}
                            onChange={(e) => {
                              const value = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, degree: value } : item
                                ),
                              }));
                            }}
                            placeholder="Bachelor of Engineering"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label>Field of study</Label>
                          <Input
                            value={edu.fieldOfStudy}
                            onChange={(e) => {
                              const value = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, fieldOfStudy: value } : item
                                ),
                              }));
                            }}
                            placeholder="Computer Engineering"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1">
                          <Label>Start year</Label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={edu.startYearText}
                            onChange={(e) => {
                              const value = e.target.value.replace(/[^\d]/g, "").slice(0, 4);
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, startYearText: value } : item
                                ),
                              }));
                            }}
                            onBlur={(e) => {
                              const trimmed = e.target.value.trim();
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, startYearText: trimmed } : item
                                ),
                              }));
                            }}
                            placeholder="2023"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label>Graduation year</Label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={edu.graduationYearText}
                            onChange={(e) => {
                              const value = e.target.value.replace(/[^\d]/g, "").slice(0, 4);
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, graduationYearText: value } : item
                                ),
                              }));
                            }}
                            onBlur={(e) => {
                              const trimmed = e.target.value.trim();
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, graduationYearText: trimmed } : item
                                ),
                              }));
                            }}
                            placeholder="2027"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label>Status</Label>
                          <Select
                            value={edu.status || "unspecified"}
                            onValueChange={(val) => {
                              const nextStatus =
                                val === "currently_studying" || val === "graduated" ? val : "";
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, status: nextStatus } : item
                                ),
                              }));
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unspecified">Select status</SelectItem>
                              <SelectItem value="currently_studying">Currently studying</SelectItem>
                              <SelectItem value="graduated">Graduated</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label>CGPA / Academic details</Label>
                          <Input
                            value={edu.academicInfo}
                            onChange={(e) => {
                              const value = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                education: prev.education.map((item, i) =>
                                  i === idx ? { ...item, academicInfo: value } : item
                                ),
                              }));
                            }}
                            placeholder="e.g. 9.87 CGPA"
                          />
                        </div>
                      </div>

                      {showYearError && (
                        <p className="text-xs font-medium text-red-600">{showYearError}</p>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Skills &amp; Technologies</CardTitle>
              <CardDescription>
                Used directly for technical skills alignment (30% of startup match).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag("skills", skillInput, () => setSkillInput(""));
                    }
                  }}
                  placeholder="Add a skill (e.g. TypeScript, Python, PyTorch, PostgreSQL)"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => addTag("skills", skillInput, () => setSkillInput(""))}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {form.skills.length === 0 ? (
                  <p className="text-xs text-neutral-500">No skills added yet.</p>
                ) : (
                  form.skills.map((skill) => (
                    <Badge key={skill} variant="default" className="gap-1.5 py-1 pl-2.5 pr-1.5">
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            skills: form.skills.filter((s) => s !== skill),
                          })
                        }
                        className="rounded hover:bg-neutral-200 px-1 text-neutral-500 cursor-pointer"
                        aria-label={`Remove ${skill}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 3: Internships, Experience, Projects & Achievements */}
      {showSection(3) && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Internships &amp; Work Experience</CardTitle>
                <CardDescription>Prior roles referenced in founder email personalization.</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      internships: [
                        ...prev.internships,
                        { company: "", role: "", duration: "", description: "" },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add internship
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      experience: [
                        ...prev.experience,
                        { company: "", role: "", duration: "", description: "" },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add full-time role
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {form.internships.length === 0 && form.experience.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  No internships or work experience added yet. Projects alone work great for students too.
                </p>
              ) : (
                <>
                  {form.internships.map((item, idx) => (
                    <div
                      key={`intern-${idx}`}
                      className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50/40 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="outline">Internship</Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setForm({
                              ...form,
                              internships: form.internships.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-neutral-500" />
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label>Role</Label>
                          <Input
                            placeholder="Role (e.g. Full Stack Intern)"
                            value={item.role}
                            onChange={(e) => {
                              const next = [...form.internships];
                              next[idx] = { ...item, role: e.target.value };
                              setForm({ ...form, internships: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Company</Label>
                          <Input
                            placeholder="Company"
                            value={item.company}
                            onChange={(e) => {
                              const next = [...form.internships];
                              next[idx] = { ...item, company: e.target.value };
                              setForm({ ...form, internships: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Duration</Label>
                          <Input
                            placeholder="Duration (e.g. May–Jul 2025)"
                            value={item.duration ?? ""}
                            onChange={(e) => {
                              const next = [...form.internships];
                              next[idx] = { ...item, duration: e.target.value };
                              setForm({ ...form, internships: next });
                            }}
                          />
                        </div>
                      </div>
                      <Textarea
                        rows={4}
                        placeholder="What did you build or ship?"
                        value={item.description ?? ""}
                        onChange={(e) => {
                          const next = [...form.internships];
                          next[idx] = { ...item, description: e.target.value };
                          setForm({ ...form, internships: next });
                        }}
                      />
                    </div>
                  ))}
                  {form.experience.map((item, idx) => (
                    <div
                      key={`exp-${idx}`}
                      className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50/40 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="outline">Experience</Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setForm({
                              ...form,
                              experience: form.experience.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-neutral-500" />
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label>Role</Label>
                          <Input
                            placeholder="Role"
                            value={item.role}
                            onChange={(e) => {
                              const next = [...form.experience];
                              next[idx] = { ...item, role: e.target.value };
                              setForm({ ...form, experience: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Company</Label>
                          <Input
                            placeholder="Company"
                            value={item.company}
                            onChange={(e) => {
                              const next = [...form.experience];
                              next[idx] = { ...item, company: e.target.value };
                              setForm({ ...form, experience: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Duration</Label>
                          <Input
                            placeholder="Duration"
                            value={item.duration ?? ""}
                            onChange={(e) => {
                              const next = [...form.experience];
                              next[idx] = { ...item, duration: e.target.value };
                              setForm({ ...form, experience: next });
                            }}
                          />
                        </div>
                      </div>
                      <Textarea
                        rows={4}
                        placeholder="Key contributions"
                        value={item.description ?? ""}
                        onChange={(e) => {
                          const next = [...form.experience];
                          next[idx] = { ...item, description: e.target.value };
                          setForm({ ...form, experience: next });
                        }}
                      />
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Projects</CardTitle>
                <CardDescription>Technical or product builds that prove your hands-on fit.</CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    projects: [
                      ...prev.projects,
                      { title: "", description: "", technologies: [], url: "" },
                    ],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add project
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {form.projects.length === 0 ? (
                <p className="text-sm text-neutral-500">No projects added yet.</p>
              ) : (
                form.projects.map((proj, idx) => (
                  <div
                    key={idx}
                    className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50/40 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Input
                        placeholder="Project title"
                        value={proj.title}
                        onChange={(e) => {
                          const next = [...form.projects];
                          next[idx] = { ...proj, title: e.target.value };
                          setForm({ ...form, projects: next });
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setForm({
                            ...form,
                            projects: form.projects.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-neutral-500" />
                      </Button>
                    </div>
                    <Textarea
                      placeholder="Concise description of what it does and your role"
                      value={proj.description}
                      onChange={(e) => {
                        const next = [...form.projects];
                        next[idx] = { ...proj, description: e.target.value };
                        setForm({ ...form, projects: next });
                      }}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        placeholder="Technologies (comma-separated, e.g. React, Go, Docker)"
                        value={proj.technologies.join(", ")}
                        onChange={(e) => {
                          const next = [...form.projects];
                          next[idx] = {
                            ...proj,
                            technologies: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          };
                          setForm({ ...form, projects: next });
                        }}
                      />
                      <Input
                        placeholder="Project / GitHub URL (optional)"
                        value={proj.url ?? ""}
                        onChange={(e) => {
                          const next = [...form.projects];
                          next[idx] = { ...proj, url: e.target.value };
                          setForm({ ...form, projects: next });
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Achievements</CardTitle>
              <CardDescription>Hackathons, fellowships, open-source merges, or academic honors.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={achievementInput}
                  onChange={(e) => setAchievementInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag("achievements", achievementInput, () => setAchievementInput(""));
                    }
                  }}
                  placeholder="e.g. Smart India Hackathon Finalist 2025"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    addTag("achievements", achievementInput, () => setAchievementInput(""))
                  }
                >
                  Add
                </Button>
              </div>
              {form.achievements.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {form.achievements.map((ach) => (
                    <li
                      key={ach}
                      className="flex items-center justify-between rounded-md border border-neutral-200 px-3 py-1.5"
                    >
                      <span>{ach}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            achievements: form.achievements.filter((a) => a !== ach),
                          })
                        }
                        className="text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 4: Career Preferences */}
      {showSection(4) && (
        <Card>
          <CardHeader>
            <CardTitle>Career &amp; Startup Preferences</CardTitle>
            <CardDescription>
              Used for role relevance (20%), industry interest (15%), and education/location fit (10%).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Desired roles</Label>
              <div className="flex gap-2">
                <Input
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag("desiredRoles", roleInput, () => setRoleInput(""));
                    }
                  }}
                  placeholder="Type a role or pick suggestions below"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => addTag("desiredRoles", roleInput, () => setRoleInput(""))}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ROLE_SUGGESTIONS.map((role) => {
                  const active = form.desiredRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleArrayOption("desiredRoles", role)}
                      className={`rounded-md border px-2.5 py-1 text-xs transition cursor-pointer ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Preferred industries</Label>
              <div className="flex flex-wrap gap-2">
                {INDUSTRY_OPTIONS.map((industry) => {
                  const active = form.preferredIndustries.includes(industry);
                  return (
                    <button
                      key={industry}
                      type="button"
                      onClick={() => toggleArrayOption("preferredIndustries", industry)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                      }`}
                    >
                      {industry}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Preferred locations</Label>
                <div className="flex flex-wrap gap-2">
                  {LOCATION_OPTIONS.map((loc) => {
                    const active = form.preferredLocations.includes(loc);
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => toggleArrayOption("preferredLocations", loc)}
                        className={`rounded-md border px-2.5 py-1 text-xs transition cursor-pointer ${
                          active
                            ? "border-neutral-900 bg-neutral-900 text-white"
                            : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        {loc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Work mode preference</Label>
                <Select
                  value={form.workMode}
                  onValueChange={(val: "remote" | "hybrid" | "onsite" | "any") =>
                    setForm({ ...form, workMode: val })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Flexible (Any)</SelectItem>
                    <SelectItem value="onsite">On-site</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Preferred startup stages</Label>
              <div className="flex flex-wrap gap-2">
                {STAGE_OPTIONS.map((stage) => {
                  const active = form.preferredStages.includes(stage);
                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => toggleArrayOption("preferredStages", stage)}
                      className={`rounded-md border px-2.5 py-1 text-xs transition cursor-pointer ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                      }`}
                    >
                      {stage}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation / Save footer */}
      <div className="flex items-center justify-between border-t border-neutral-200 pt-4">
        {mode === "onboarding" ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => saveProfile(false)}
                disabled={saving}
              >
                Save progress
              </Button>
              {step < 4 ? (
                <Button type="button" onClick={() => setStep((s) => Math.min(4, s + 1))}>
                  Next step
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={() => saveProfile(true)} disabled={saving}>
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Complete &amp; Discover Startups
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="ml-auto">
            <Button type="button" onClick={() => saveProfile(false)} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Profile
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

