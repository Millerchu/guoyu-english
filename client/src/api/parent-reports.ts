import { isValidCalendarMonth, shiftCalendarMonth, type LearningCalendarDay } from "./calendar";
import { SyncRejectedError } from "./errors";
import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { isRecord } from "../repositories/record-parse";

export type ReportPeriod = "weekly" | "monthly";

interface ReportSpeakSkips {
  readonly skippedCount: number;
  readonly pendingSupplementCount: number;
  readonly microphonePermissionDeniedCount: number;
  readonly microphoneUnavailableCount: number;
}

export interface ParentLearningReport {
  readonly childId: number;
  readonly timezoneId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly days: readonly LearningCalendarDay[];
  readonly completedDayCount: number;
  readonly completedCourseCount: number;
  readonly activeDurationSec: number | null;
  readonly firstReadBookCount: number;
  readonly currentFamiliarWordCount: number;
  readonly consecutiveDays: number;
  readonly streakAsOfDay: string;
  readonly speakSkips: ReportSpeakSkips;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function shiftDate(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().split("T")[0];
}

function isSelection(period: ReportPeriod, selection: string): boolean {
  if (period === "weekly") {
    return isDate(selection) && new Date(`${selection}T00:00:00Z`).getUTCDay() === 1 && isDate(shiftDate(selection, 6));
  }
  return isValidCalendarMonth(selection) && !selection.startsWith("0000");
}

export function adjacentReportPeriod(period: ReportPeriod, start: string, delta: number): string | null {
  const selection = period === "weekly" ? shiftDate(start, delta * 7) : shiftCalendarMonth(start.slice(0, 7), delta);
  return isSelection(period, selection) ? selection : null;
}

function parseSpeakSkips(value: unknown): ReportSpeakSkips | null {
  if (!isRecord(value)) return null;
  const { skippedCount, pendingSupplementCount, microphonePermissionDeniedCount, microphoneUnavailableCount } = value;
  if (!isCount(skippedCount) || !isCount(pendingSupplementCount) || pendingSupplementCount > skippedCount
      || !isCount(microphonePermissionDeniedCount) || !isCount(microphoneUnavailableCount)
      || microphonePermissionDeniedCount + microphoneUnavailableCount > skippedCount) return null;
  return { skippedCount, pendingSupplementCount, microphonePermissionDeniedCount, microphoneUnavailableCount };
}

function parseReport(value: unknown, childId: number, period: ReportPeriod, selection: string | null): ParentLearningReport | null {
  if (!isRecord(value) || value.childId !== childId || typeof value.timezoneId !== "string" || !value.timezoneId
      || !isDate(value.periodStart) || !isDate(value.periodEnd) || !Array.isArray(value.days)
      || !isCount(value.completedDayCount) || !isCount(value.completedCourseCount)
      || (value.activeDurationSec !== null && !isCount(value.activeDurationSec))
      || !isCount(value.firstReadBookCount) || !isCount(value.currentFamiliarWordCount)
      || !isCount(value.consecutiveDays) || !isDate(value.streakAsOfDay)) return null;

  const { periodStart, periodEnd, days: rawDays } = value;
  const startParam = period === "weekly" ? periodStart : periodStart.slice(0, 7);
  if ((selection && selection !== startParam) || !isSelection(period, startParam)) return null;
  if (period === "weekly" ? periodEnd !== shiftDate(periodStart, 6)
      : periodStart !== `${startParam}-01` || periodEnd.slice(0, 7) !== startParam
        || !shiftDate(periodEnd, 1).endsWith("-01")) return null;
  const span = (Date.parse(periodEnd) - Date.parse(periodStart)) / 86_400_000 + 1;
  if (rawDays.length !== span) return null;

  const days: LearningCalendarDay[] = [];
  for (let index = 0; index < rawDays.length; index += 1) {
    const day: unknown = rawDays[index];
    if (!isRecord(day) || day.learningDay !== shiftDate(periodStart, index) || typeof day.completed !== "boolean") return null;
    days.push({ learningDay: day.learningDay, completed: day.completed });
  }
  const speakSkips = parseSpeakSkips(value.speakSkips);
  if (!speakSkips || days.filter((day) => day.completed).length !== value.completedDayCount) return null;
  return { childId, timezoneId: value.timezoneId, periodStart, periodEnd, days,
    completedDayCount: value.completedDayCount, completedCourseCount: value.completedCourseCount,
    activeDurationSec: value.activeDurationSec, firstReadBookCount: value.firstReadBookCount,
    currentFamiliarWordCount: value.currentFamiliarWordCount, consecutiveDays: value.consecutiveDays,
    streakAsOfDay: value.streakAsOfDay, speakSkips };
}

export async function fetchParentReport(childId: number, period: ReportPeriod, selection: string | null,
  options: SyncHttpTransportOptions): Promise<ParentLearningReport> {
  if (!Number.isSafeInteger(childId) || childId < 1 || (selection !== null && !isSelection(period, selection))) {
    throw new SyncRejectedError("INVALID_ARGUMENT");
  }
  const param = period === "weekly" ? "weekStart" : "month";
  const suffix = selection === null ? "" : `&${param}=${encodeURIComponent(selection)}`;
  const value = await createApiRequest(options)("GET", `/api/v1/parent/reports/${period}?childId=${childId}${suffix}`);
  const report = parseReport(value, childId, period, selection);
  if (!report) throw new SyncRejectedError("BAD_RESPONSE");
  return report;
}
