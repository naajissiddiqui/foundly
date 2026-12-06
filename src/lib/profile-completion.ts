import type { ICandidateProfile } from "@/models/CandidateProfile";

export type ProfileCompletionInput = Partial<
  Pick<
    ICandidateProfile,
    | "fullName"
    | "email"
    | "location"
    | "linkedinUrl"
    | "portfolioUrl"
    | "headline"
    | "education"
    | "skills"
    | "internships"
    | "experience"
    | "projects"
    | "achievements"
    | "desiredRoles"
    | "preferredIndustries"
    | "preferredLocations"
    | "preferredStages"
  >
>;

/**
 * Computes an honest 0-100 profile completion percentage based on filled sections.
 */
export function calculateProfileCompletion(profile: ProfileCompletionInput): number {
  let score = 0;

  if (profile.fullName && profile.fullName.trim().length > 1) score += 8;
  if (profile.email && profile.email.trim().length > 3) score += 7;
  if (profile.location && profile.location.trim().length > 1) score += 7;
  if (profile.linkedinUrl || profile.portfolioUrl) score += 8;
  if (profile.headline && profile.headline.trim().length > 3) score += 5;

  if (profile.education && profile.education.length > 0) score += 12;
  if (profile.skills && profile.skills.length >= 3) score += 15;
  else if (profile.skills && profile.skills.length > 0) score += 8;

  const hasWork =
    (profile.experience && profile.experience.length > 0) ||
    (profile.internships && profile.internships.length > 0);
  if (hasWork) score += 10;

  if (profile.projects && profile.projects.length > 0) score += 10;
  if (profile.achievements && profile.achievements.length > 0) score += 3;

  if (profile.desiredRoles && profile.desiredRoles.length > 0) score += 6;
  if (profile.preferredIndustries && profile.preferredIndustries.length > 0) score += 5;
  if (profile.preferredLocations && profile.preferredLocations.length > 0) score += 4;

  return Math.min(100, Math.round(score));
}

