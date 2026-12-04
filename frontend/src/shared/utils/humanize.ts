export const MOOD_LEVELS = [
  { value: 1, label: "Very Low", summary: "Mostly Very Low" },
  { value: 2, label: "Low", summary: "Mostly Low" },
  { value: 3, label: "Okay", summary: "Mostly Okay" },
  { value: 4, label: "Good", summary: "Mostly Good" },
  { value: 5, label: "Great", summary: "Mostly Great" },
] as const;

export const ACTIVITY_LEVELS = [
  { value: 1, label: "Resting", summary: "Mostly Resting" },
  { value: 2, label: "Light Walk", summary: "Light Activity" },
  { value: 3, label: "Moderate", summary: "Moderate Activity" },
  { value: 4, label: "Active", summary: "Usually Active" },
  { value: 5, label: "Very Active", summary: "Very Active" },
] as const;

export function formatMoodWord(value?: number | null): string {
  if (value == null || Number.isNaN(value)) return "Not recorded";
  const rounded = Math.min(5, Math.max(1, Math.round(value)));
  return MOOD_LEVELS.find((m) => m.value === rounded)?.label ?? "Okay";
}

export function formatMoodSummary(value?: number | null): string {
  if (value == null || Number.isNaN(value) || value <= 0) return "Still learning";
  const rounded = Math.min(5, Math.max(1, Math.round(value)));
  return MOOD_LEVELS.find((m) => m.value === rounded)?.summary ?? "Mostly Okay";
}

export function formatActivityWord(value?: number | null): string {
  if (value == null || Number.isNaN(value)) return "Not recorded";
  const rounded = Math.min(5, Math.max(1, Math.round(value)));
  return ACTIVITY_LEVELS.find((a) => a.value === rounded)?.label ?? "Moderate";
}

export function formatActivitySummary(value?: number | null): string {
  if (value == null || Number.isNaN(value) || value <= 0) return "Still learning";
  const rounded = Math.min(5, Math.max(1, Math.round(value)));
  return ACTIVITY_LEVELS.find((a) => a.value === rounded)?.summary ?? "Moderate Activity";
}

export function formatSeverityLabel(severity?: string): string {
  switch (severity?.toLowerCase()) {
    case "high":
      return "Urgent Priority";
    case "medium":
      return "Needs Check-in";
    case "low":
      return "Gentle Reminder";
    default:
      return "Gentle Reminder";
  }
}

export function formatAnomalyDetails(type?: string): {
  title: string;
  description: string;
  shortLabel: string;
} {
  switch (type?.toLowerCase()) {
    case "mood_deviation":
      return {
        title: "Mood deviation",
        shortLabel: "Mood change",
        description: "Recent mood check-ins have shifted from their usual pattern.",
      };
    case "activity_deviation":
      return {
        title: "Activity change",
        shortLabel: "Activity change",
        description: "Daily movement is lower or different than their typical routine.",
      };
    case "frequency_deviation":
      return {
        title: "Check-in routine change",
        shortLabel: "Routine shift",
        description: "How often they check in has changed compared to previous weeks.",
      };
    case "missed_checkin":
      return {
        title: "Missed check-in",
        shortLabel: "Missed check-in",
        description: "It has been longer than usual since their last check-in.",
      };
    default:
      return {
        title: type ? type.replace(/_/g, " ") : "Routine change",
        shortLabel: "Routine change",
        description: "A change from their usual daily pattern was noticed.",
      };
  }
}

export function formatTrendDirection(direction?: string): string {
  switch (direction?.toLowerCase()) {
    case "worsening":
      return "Needs closer care";
    case "improving":
      return "Getting better";
    case "stable":
      return "Holding steady";
    default:
      return direction || "";
  }
}

export function formatDurationWords(days?: number): string {
  if (!days || days <= 0) return "";
  if (days === 1) return "Noticed for one day";
  return `Ongoing for ${days} days`;
}

export function formatFriendlyDateTime(iso?: string | null, fallback = "No check-ins yet"): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / (1000 * 60 * 60 * 24));
  const timeStr = date.toLocaleTimeString(undefined, { timeStyle: "short" });

  if (diffDays === 0) return `Today at ${timeStr}`;
  if (diffDays === 1) return `Yesterday at ${timeStr}`;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatCountInWords(count: number, singular: string, plural?: string): string {
  const pluralForm = plural ?? `${singular}s`;
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const label = count >= 0 && count <= 10 ? words[count] : String(count);
  const capitalized = label.charAt(0).toUpperCase() + label.slice(1);
  return `${capitalized} ${count === 1 ? singular : pluralForm}`;
}

export function formatCheckinFrequencyWords(weeklyCount: number): string {
  if (weeklyCount <= 0) return "No check-ins this week";
  if (weeklyCount === 1) return "Checked in once this week";
  if (weeklyCount >= 7) return "Checked in every day this week";
  return `${formatCountInWords(weeklyCount, "time")} this week`;
}

export function formatAuditActionWords(action: string): string {
  const normalized = action.toLowerCase();
  const map: Record<string, string> = {
    login: "Signed in",
    signup: "Created account",
    checkin_created: "Completed daily check-in",
    anomaly_ack: "Acknowledged an alert",
    anomaly_acknowledged: "Acknowledged an alert",
    anomaly_review: "Reviewed an alert",
    health_note_created: "Added a care note",
    baseline_reset: "Recalibrated routine baseline",
    caregiver_assigned: "Assigned a caregiver",
    family_granted: "Invited a family member",
    family_revoked: "Removed family access",
    account_toggled: "Updated account status",
    password_reset: "Reset account password",
  };
  if (map[normalized]) return map[normalized];
  const cleaned = action.replace(/_/g, " ");
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatAuditTargetWords(targetType?: string): string {
  if (!targetType) return "General";
  switch (targetType.toLowerCase()) {
    case "elder":
    case "user":
      return "Senior profile";
    case "anomaly":
    case "alert":
      return "Care alert";
    case "health_note":
      return "Care note";
    case "family":
    case "family_access":
      return "Family access";
    case "account":
      return "User account";
    case "baseline":
      return "Routine baseline";
    default:
      return targetType.replace(/_/g, " ");
  }
}
