import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { SyncRejectedError } from "./errors";
import { isRecord } from "../repositories/record-parse";
import { encodeQuery } from "./query";

export interface LearningCalendarDay {
  readonly learningDay: string;
  readonly completed: boolean;
}

export interface LearningCalendarMonth {
  readonly childId: number;
  readonly month: string;
  readonly timezoneId: string;
  readonly completedDays: readonly string[];
  readonly completedDayCount: number;
  readonly days: readonly LearningCalendarDay[];
}

export interface CalendarGridCell {
  readonly key: string;
  readonly learningDay: string | null;
  readonly dayNumber: number | null;
  readonly completed: boolean;
}

const DEFAULT_TIMEZONE = "Asia/Shanghai";
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidCalendarMonth(month: string): boolean {
  const match = MONTH_PATTERN.exec(month);
  if (!match) return false;
  const monthNum = Number(match[2]);
  return monthNum >= 1 && monthNum <= 12;
}

/** 按指定儿童时区（默认 Asia/Shanghai）计算 YYYY-MM，绝不用设备本地时区切分日期。 */
export function formatCalendarMonth(date: Date, timezoneId = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezoneId,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((item) => item.type === "year")?.value ?? "1970";
  const month = parts.find((item) => item.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function shiftCalendarMonth(month: string, deltaMonths: number): string {
  const parsed = parseMonthNumbers(month);
  if (!parsed) {
    throw new SyncRejectedError("INVALID_ARGUMENT");
  }
  const zeroBased = parsed.year * 12 + (parsed.month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (zeroBased % 12 + 12) % 12 + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatCalendarMonthLabel(month: string): string {
  const parsed = parseMonthNumbers(month);
  if (!parsed) return month;
  return `${parsed.year} 年 ${parsed.month} 月`;
}

/** 生成周一到周日的月历网格（仅标记每日完成状态，不含连续天数徽章与时长统计）。 */
export function buildCalendarMonthGrid(
  month: string,
  completedDays: readonly string[],
): readonly CalendarGridCell[] {
  const parsed = parseMonthNumbers(month);
  if (!parsed) return [];
  const completedSet = new Set(completedDays);
  const firstWeekdayUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, 1)).getUTCDay();
  const leadingBlanks = (firstWeekdayUtc + 6) % 7; // 周一=0 .. 周日=6
  const totalDays = new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate();

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push({
      key: `blank-${month}-${i}`,
      learningDay: null,
      dayNumber: null,
      completed: false,
    });
  }
  for (let day = 1; day <= totalDays; day++) {
    const learningDay = `${month}-${String(day).padStart(2, "0")}`;
    cells.push({
      key: learningDay,
      learningDay,
      dayNumber: day,
      completed: completedSet.has(learningDay),
    });
  }
  return cells;
}

export function parseLearningCalendarMonth(value: unknown): LearningCalendarMonth | null {
  if (
    !isRecord(value)
    || typeof value.childId !== "number"
    || !Number.isSafeInteger(value.childId)
    || value.childId < 1
    || typeof value.month !== "string"
    || !isValidCalendarMonth(value.month)
    || typeof value.timezoneId !== "string"
    || value.timezoneId.length === 0
    || !Array.isArray(value.completedDays)
    || typeof value.completedDayCount !== "number"
    || !Number.isSafeInteger(value.completedDayCount)
    || value.completedDayCount < 0
    || !Array.isArray(value.days)
  ) {
    return null;
  }

  const completedDays: string[] = [];
  for (const item of value.completedDays) {
    if (typeof item !== "string" || !DATE_PATTERN.test(item)) return null;
    if (!completedDays.includes(item)) {
      completedDays.push(item);
    }
  }

  const days: LearningCalendarDay[] = [];
  for (const item of value.days) {
    if (
      !isRecord(item)
      || typeof item.learningDay !== "string"
      || !DATE_PATTERN.test(item.learningDay)
      || typeof item.completed !== "boolean"
    ) {
      return null;
    }
    days.push({
      learningDay: item.learningDay,
      completed: item.completed,
    });
  }

  if (completedDays.length !== value.completedDayCount) {
    return null;
  }

  return {
    childId: value.childId,
    month: value.month,
    timezoneId: value.timezoneId,
    completedDays,
    completedDayCount: value.completedDayCount,
    days,
  };
}

export function createLearningCalendarApi(options: SyncHttpTransportOptions) {
  const request = createApiRequest(options);
  return {
    async getMonth(childId: number, month: string): Promise<LearningCalendarMonth> {
      if (!Number.isSafeInteger(childId) || childId < 1 || !isValidCalendarMonth(month)) {
        throw new SyncRejectedError("INVALID_ARGUMENT");
      }
      const params = encodeQuery({
        childId: String(childId),
        month,
      });
      const data = await request("GET", `/api/v1/learning/calendar?${params}`);
      const parsed = parseLearningCalendarMonth(data);
      if (!parsed || parsed.childId !== childId || parsed.month !== month) {
        throw new SyncRejectedError("BAD_RESPONSE");
      }
      return parsed;
    },
  };
}

function parseMonthNumbers(month: string): { year: number; month: number } | null {
  const match = MONTH_PATTERN.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12) return null;
  return { year, month: monthNum };
}
