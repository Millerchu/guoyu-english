import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { SyncRejectedError } from "./errors";
import { isRecord } from "../repositories/record-parse";

export interface ParentSession {
  readonly parentToken: string;
  readonly expiresAt: string;
}

export interface ParentDashboardSpeakSkip {
  readonly targetId: string;
  readonly reason: string;
  readonly supplemented: boolean;
}

export interface ParentDashboardChild {
  readonly childId: number;
  readonly nickname: string;
  readonly ageBand: string;
  readonly timezoneId: string;
  readonly learningDay: string;
  readonly todayTaskIssued: boolean;
  readonly taskId: string | null;
  readonly todayCompleted: boolean;
  readonly stickerGranted: boolean;
  readonly requiredStepIds: readonly string[];
  readonly completedStepIds: readonly string[];
  readonly confirmedStarsTotal: number;
  readonly todayConfirmedStars: number;
  readonly todaySkippedSpeakCount: number;
  readonly todayPendingSpeakSupplementCount: number;
  readonly todaySpeakSkips: readonly ParentDashboardSpeakSkip[];
  readonly lastSyncCursor: number;
  readonly lastEventOccurredAt: string | null;
}

export interface ParentDeviceSummary {
  readonly deviceId: string;
  readonly platform: string;
  readonly deviceName: string | null;
  readonly revoked: boolean;
  readonly childIds: readonly number[];
}

export interface ParentDashboard {
  readonly familyId: number;
  readonly selectedChildId: number | null;
  readonly currentDeviceId: string | null;
  readonly streamEpoch: string | null;
  readonly children: readonly ParentDashboardChild[];
  readonly devices: readonly ParentDeviceSummary[];
}

export interface RevokeDeviceResult {
  readonly deviceId: string;
  readonly revoked: boolean;
}

export class ParentOfflineSessionError extends Error {
  readonly code = "OFFLINE_SESSION_FORBIDDEN";

  constructor() {
    super("当前处于离线状态，不能新建家长会话，请连接家庭服务后再验证 PIN");
    this.name = "ParentOfflineSessionError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isValidParentPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function isParentSessionActive(session: ParentSession | null, nowMs = Date.now()): boolean {
  if (!session) return false;
  const expiresMs = Date.parse(session.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

export function isClientOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function parseParentSession(value: unknown): ParentSession | null {
  if (
    !isRecord(value)
    || typeof value.parentToken !== "string"
    || !/^pt\.[A-Za-z0-9_-]+$/.test(value.parentToken)
    || typeof value.expiresAt !== "string"
    || !Number.isFinite(Date.parse(value.expiresAt))
  ) {
    return null;
  }
  return {
    parentToken: value.parentToken,
    expiresAt: value.expiresAt,
  };
}

export function parseParentDashboard(value: unknown): ParentDashboard | null {
  if (
    !isRecord(value)
    || !isPositiveInteger(value.familyId)
    || (value.selectedChildId !== null && !isPositiveInteger(value.selectedChildId))
    || (value.currentDeviceId !== null && typeof value.currentDeviceId !== "string")
    || (value.streamEpoch !== null && typeof value.streamEpoch !== "string")
    || !Array.isArray(value.children)
    || !Array.isArray(value.devices)
  ) {
    return null;
  }

  const children: ParentDashboardChild[] = [];
  for (const item of value.children) {
    const parsed = parseDashboardChild(item);
    if (!parsed) return null;
    children.push(parsed);
  }

  const devices: ParentDeviceSummary[] = [];
  for (const item of value.devices) {
    const parsed = parseDeviceSummary(item);
    if (!parsed) return null;
    devices.push(parsed);
  }

  return {
    familyId: value.familyId,
    selectedChildId: value.selectedChildId,
    currentDeviceId: value.currentDeviceId,
    streamEpoch: value.streamEpoch,
    children,
    devices,
  };
}

export function parseRevokeDeviceResult(value: unknown): RevokeDeviceResult | null {
  if (
    !isRecord(value)
    || typeof value.deviceId !== "string"
    || !/^[0-9a-f-]{36}$/i.test(value.deviceId)
    || typeof value.revoked !== "boolean"
  ) {
    return null;
  }
  return {
    deviceId: value.deviceId,
    revoked: value.revoked,
  };
}

export function createParentApi(options: SyncHttpTransportOptions) {
  return {
    async openSession(pin: string, online = !isClientOffline()): Promise<ParentSession> {
      if (!online) {
        throw new ParentOfflineSessionError();
      }
      if (!isValidParentPin(pin)) {
        throw new SyncRejectedError("INVALID_ARGUMENT");
      }
      const request = createApiRequest(options);
      const data = await request("POST", "/api/v1/parent/sessions", JSON.stringify({ pin }));
      const parsed = parseParentSession(data);
      if (!parsed) {
        throw new SyncRejectedError("BAD_RESPONSE");
      }
      return parsed;
    },

    async dashboard(parentToken: string, childId?: number): Promise<ParentDashboard> {
      const request = createApiRequest({
        baseUrl: options.baseUrl,
        fetchImpl: options.fetchImpl,
        deviceToken: parentToken,
      });
      const query = childId !== undefined ? `?childId=${encodeURIComponent(String(childId))}` : "";
      const data = await request("GET", `/api/v1/parent/dashboard${query}`);
      const parsed = parseParentDashboard(data);
      if (!parsed) {
        throw new SyncRejectedError("BAD_RESPONSE");
      }
      return parsed;
    },

    async revokeDevice(parentToken: string, deviceId: string): Promise<RevokeDeviceResult> {
      const request = createApiRequest({
        baseUrl: options.baseUrl,
        fetchImpl: options.fetchImpl,
        deviceToken: parentToken,
      });
      const data = await request("DELETE", `/api/v1/parent/devices/${encodeURIComponent(deviceId)}`);
      const parsed = parseRevokeDeviceResult(data);
      if (!parsed) {
        throw new SyncRejectedError("BAD_RESPONSE");
      }
      return parsed;
    },
  };
}

function parseDashboardChild(value: unknown): ParentDashboardChild | null {
  if (
    !isRecord(value)
    || !isPositiveInteger(value.childId)
    || typeof value.nickname !== "string"
    || typeof value.ageBand !== "string"
    || typeof value.timezoneId !== "string"
    || typeof value.learningDay !== "string"
    || !/^\d{4}-\d{2}-\d{2}$/.test(value.learningDay)
    || typeof value.todayTaskIssued !== "boolean"
    || (value.taskId !== null && typeof value.taskId !== "string")
    || typeof value.todayCompleted !== "boolean"
    || typeof value.stickerGranted !== "boolean"
    || !isStringArray(value.requiredStepIds)
    || !isStringArray(value.completedStepIds)
    || !isNonNegativeInteger(value.confirmedStarsTotal)
    || !isNonNegativeInteger(value.todayConfirmedStars)
    || !isNonNegativeInteger(value.todaySkippedSpeakCount)
    || !isNonNegativeInteger(value.todayPendingSpeakSupplementCount)
    || !Array.isArray(value.todaySpeakSkips)
    || !isNonNegativeInteger(value.lastSyncCursor)
    || (value.lastEventOccurredAt !== null && typeof value.lastEventOccurredAt !== "string")
  ) {
    return null;
  }

  const todaySpeakSkips: ParentDashboardSpeakSkip[] = [];
  for (const item of value.todaySpeakSkips) {
    if (
      !isRecord(item)
      || typeof item.targetId !== "string"
      || typeof item.reason !== "string"
      || typeof item.supplemented !== "boolean"
    ) {
      return null;
    }
    todaySpeakSkips.push({
      targetId: item.targetId,
      reason: item.reason,
      supplemented: item.supplemented,
    });
  }

  return {
    childId: value.childId,
    nickname: value.nickname,
    ageBand: value.ageBand,
    timezoneId: value.timezoneId,
    learningDay: value.learningDay,
    todayTaskIssued: value.todayTaskIssued,
    taskId: value.taskId,
    todayCompleted: value.todayCompleted,
    stickerGranted: value.stickerGranted,
    requiredStepIds: [...value.requiredStepIds],
    completedStepIds: [...value.completedStepIds],
    confirmedStarsTotal: value.confirmedStarsTotal,
    todayConfirmedStars: value.todayConfirmedStars,
    todaySkippedSpeakCount: value.todaySkippedSpeakCount,
    todayPendingSpeakSupplementCount: value.todayPendingSpeakSupplementCount,
    todaySpeakSkips,
    lastSyncCursor: value.lastSyncCursor,
    lastEventOccurredAt: value.lastEventOccurredAt,
  };
}

function parseDeviceSummary(value: unknown): ParentDeviceSummary | null {
  if (
    !isRecord(value)
    || typeof value.deviceId !== "string"
    || typeof value.platform !== "string"
    || (value.deviceName !== null && value.deviceName !== undefined && typeof value.deviceName !== "string")
    || typeof value.revoked !== "boolean"
    || !Array.isArray(value.childIds)
  ) {
    return null;
  }
  const childIds: number[] = [];
  for (const id of value.childIds) {
    if (!isPositiveInteger(id)) return null;
    childIds.push(id);
  }
  return {
    deviceId: value.deviceId,
    platform: value.platform,
    deviceName: typeof value.deviceName === "string" ? value.deviceName : null,
    revoked: value.revoked,
    childIds,
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
