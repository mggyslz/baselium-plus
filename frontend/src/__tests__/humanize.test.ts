import { describe, expect, it } from "vitest";
import {
  formatActivitySummary,
  formatActivityWord,
  formatAnomalyDetails,
  formatCheckinFrequencyWords,
  formatCountInWords,
  formatDurationWords,
  formatMoodSummary,
  formatMoodWord,
  formatSeverityLabel,
  formatTrendDirection,
} from "../shared/utils/humanize";

describe("humanize plain-language helpers", () => {
  it("converts numeric mood and activity ratings into understandable words", () => {
    expect(formatMoodWord(1)).toBe("Very Low");
    expect(formatMoodWord(4)).toBe("Good");
    expect(formatMoodSummary(3.8)).toBe("Mostly Good");
    expect(formatActivityWord(2)).toBe("Light Walk");
    expect(formatActivitySummary(3.1)).toBe("Moderate Activity");
  });

  it("converts alert severities, trends, and durations into plain words", () => {
    expect(formatSeverityLabel("high")).toBe("Urgent Priority");
    expect(formatSeverityLabel("medium")).toBe("Needs Check-in");
    expect(formatSeverityLabel("low")).toBe("Gentle Reminder");

    expect(formatTrendDirection("worsening")).toBe("Needs closer care");
    expect(formatTrendDirection("improving")).toBe("Getting better");
    expect(formatTrendDirection("stable")).toBe("Holding steady");

    expect(formatDurationWords(1)).toBe("Noticed for one day");
    expect(formatDurationWords(3)).toBe("Ongoing for 3 days");
  });

  it("formats counts and weekly check-in frequency cleanly", () => {
    expect(formatCountInWords(1, "alert")).toBe("One alert");
    expect(formatCountInWords(3, "senior")).toBe("Three seniors");
    expect(formatCheckinFrequencyWords(0)).toBe("No check-ins this week");
    expect(formatCheckinFrequencyWords(1)).toBe("Checked in once this week");
    expect(formatCheckinFrequencyWords(7)).toBe("Checked in every day this week");
    expect(formatAnomalyDetails("missed_checkin").title).toBe("Missed check-in");
  });
});
