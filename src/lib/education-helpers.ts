import type { EducationStatus, IEducationEntry } from "@/models/CandidateProfile";

export interface EducationFormRow {
  college: string;
  degree: string;
  fieldOfStudy: string;
  startYearText: string;
  graduationYearText: string;
  status: EducationStatus | "";
  academicInfo: string;
}

export function parseYearInput(raw: string): {
  value: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: null };
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return { value: null, error: "Enter a valid 4-digit year (e.g. 2027)." };
  }
  const year = Number.parseInt(trimmed, 10);
  if (year < 1950 || year > 2040) {
    return { value: null, error: "Year must be between 1950 and 2040." };
  }
  return { value: year, error: null };
}

export function validateEducationRow(row: EducationFormRow): {
  startYearError: string | null;
  graduationYearError: string | null;
  rangeError: string | null;
  collegeError: string | null;
  degreeError: string | null;
  isValid: boolean;
} {
  const collegeError = row.college.trim() ? null : "Institution name is required.";
  const degreeError = row.degree.trim() ? null : "Degree is required.";

  const startParsed = parseYearInput(row.startYearText);
  const gradParsed = parseYearInput(row.graduationYearText);

  let rangeError: string | null = null;
  if (
    startParsed.error === null &&
    gradParsed.error === null &&
    startParsed.value !== null &&
    gradParsed.value !== null &&
    startParsed.value > gradParsed.value
  ) {
    rangeError = "Start year cannot be later than graduation year.";
  }

  return {
    collegeError,
    degreeError,
    startYearError: startParsed.error,
    graduationYearError: gradParsed.error,
    rangeError,
    isValid:
      !collegeError &&
      !degreeError &&
      !startParsed.error &&
      !gradParsed.error &&
      !rangeError,
  };
}

export function toEducationFormRow(entry: Partial<IEducationEntry>): EducationFormRow {
  return {
    college: entry.college ?? "",
    degree: entry.degree ?? "",
    fieldOfStudy: entry.fieldOfStudy ?? "",
    startYearText: entry.startYear != null ? String(entry.startYear) : "",
    graduationYearText: entry.graduationYear != null ? String(entry.graduationYear) : "",
    status: entry.status ?? "",
    academicInfo: entry.academicInfo ?? "",
  };
}

export function toEducationPayload(row: EducationFormRow): IEducationEntry {
  const startParsed = parseYearInput(row.startYearText);
  const gradParsed = parseYearInput(row.graduationYearText);
  return {
    college: row.college.trim(),
    degree: row.degree.trim(),
    fieldOfStudy: row.fieldOfStudy.trim() || null,
    startYear: startParsed.value,
    graduationYear: gradParsed.value,
    status: row.status ? row.status : null,
    academicInfo: row.academicInfo.trim() || null,
  };
}
