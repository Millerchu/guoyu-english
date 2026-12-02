import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildCalendarMonthGrid,
  createLearningCalendarApi,
  formatCalendarMonth,
  formatCalendarMonthLabel,
  shiftCalendarMonth,
} from "../src/api/calendar.ts";
import { DeviceRevokedError, SyncRejectedError } from "../src/api/errors.ts";
import {
  createParentApi,
  isParentSessionActive,
  isValidParentPin,
  ParentOfflineSessionError,
} from "../src/api/parent.ts";
import type { FetchInit, FetchLike, FetchResponse } from "../src/api/sync-transport.ts";

const homePageUrl = new URL("../src/pages/index/index.vue", import.meta.url);
const parentPageUrl = new URL("../src/pages/parent/index.vue", import.meta.url);
const calendarPageUrl = new URL("../src/pages/calendar/index.vue", import.meta.url);
const pagesJsonUrl = new URL("../src/pages.json", import.meta.url);

function jsonResponse(status: number, body: unknown): FetchResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify(body),
  };
}

function envelope(code: string, data: unknown) {
  return {
    requestId: "req-s16-s17",
    code,
    message: code,
    data,
    serverTime: "2026-12-02T12:00:00Z",
  };
}

test("S16 parent PIN rules reject offline session creation and keep PIN out of URLs", async () => {
  assert.equal(isValidParentPin("1234"), true);
  assert.equal(isValidParentPin("246810"), true);
  assert.equal(isValidParentPin("123"), false);
  assert.equal(isValidParentPin("1234567"), false);
  assert.equal(isValidParentPin("12a4"), false);

  let called = false;
  const offlineApi = createParentApi({
    deviceToken: "dt.token",
    fetchImpl: async () => {
      called = true;
      return jsonResponse(200, envelope("OK", null));
    },
  });
  await assert.rejects(() => offlineApi.openSession("246810", false), ParentOfflineSessionError);
  assert.equal(called, false);

  const requests: Array<{ url: string; init: FetchInit }> = [];
  const onlineApi = createParentApi({
    baseUrl: "https://nas.local",
    deviceToken: "dt.device-token",
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      if (url.endsWith("/api/v1/parent/sessions")) {
        const parsed = JSON.parse(init.body ?? "{}") as { pin?: string };
        if (parsed.pin !== "246810") {
          return jsonResponse(400, envelope("INVALID_ARGUMENT", null));
        }
        return jsonResponse(200, envelope("OK", {
          parentToken: "pt.valid-session-token",
          expiresAt: "2026-12-02T12:15:00Z",
        }));
      }
      if (url.includes("/api/v1/parent/dashboard")) {
        return jsonResponse(200, envelope("OK", {
          familyId: 1,
          selectedChildId: 3,
          currentDeviceId: "11111111-2222-4333-8444-555555555555",
          streamEpoch: "epoch-1",
          children: [{
            childId: 3,
            nickname: "果果",
            ageBand: "AGE_5",
            timezoneId: "Asia/Shanghai",
            learningDay: "2026-12-02",
            todayTaskIssued: true,
            taskId: "task-3-20261202",
            todayCompleted: false,
            stickerGranted: false,
            requiredStepIds: ["step-listen", "step-speak", "step-recognize", "step-read", "step-game"],
            completedStepIds: ["step-listen"],
            confirmedStarsTotal: 6,
            todayConfirmedStars: 2,
            todaySkippedSpeakCount: 1,
            todayPendingSpeakSupplementCount: 1,
            todaySpeakSkips: [{
              targetId: "sent-i-see-a-cat",
              reason: "MIC_PERMISSION_DENIED",
              supplemented: false,
            }],
            lastSyncCursor: 15,
            lastEventOccurredAt: "2026-12-02T11:30:00Z",
          }],
          devices: [{
            deviceId: "11111111-2222-4333-8444-555555555555",
            platform: "H5",
            deviceName: "客厅平板",
            revoked: false,
            childIds: [3],
          }],
        }));
      }
      if (url.includes("/api/v1/parent/devices/") && init.method === "DELETE") {
        return jsonResponse(200, envelope("OK", {
          deviceId: "11111111-2222-4333-8444-555555555555",
          revoked: true,
        }));
      }
      return jsonResponse(404, envelope("INVALID_ARGUMENT", null));
    },
  });

  // 错 PIN 被拒绝
  await assert.rejects(() => onlineApi.openSession("999999", true), SyncRejectedError);
  assert.equal(requests[0].url.includes("999999"), false);

  // 正确 PIN 获取 15 分钟会话，随后拉取今日概览并撤销设备
  const session = await onlineApi.openSession("246810", true);
  assert.equal(session.parentToken, "pt.valid-session-token");
  assert.equal(isParentSessionActive(session, Date.parse("2026-12-02T12:10:00Z")), true);
  assert.equal(isParentSessionActive(session, Date.parse("2026-12-02T12:16:00Z")), false);
  assert.equal(requests[1].url.includes("246810"), false);

  const dashboard = await onlineApi.dashboard(session.parentToken, 3);
  assert.equal(dashboard.children[0].todaySkippedSpeakCount, 1);
  assert.equal(dashboard.children[0].todaySpeakSkips[0].reason, "MIC_PERMISSION_DENIED");
  assert.equal(dashboard.devices[0].deviceName, "客厅平板");

  const revoked = await onlineApi.revokeDevice(session.parentToken, "11111111-2222-4333-8444-555555555555");
  assert.equal(revoked.revoked, true);
  assert.equal(requests[3].init.method, "DELETE");
  assert.equal(requests[3].init.headers.Authorization, "Bearer pt.valid-session-token");
});

test("S16 revoked device surfaces DeviceRevokedError", async () => {
  const api = createParentApi({
    deviceToken: "dt.revoked",
    fetchImpl: async () => jsonResponse(401, envelope("DEVICE_REVOKED", null)),
  });
  await assert.rejects(() => api.openSession("246810", true), DeviceRevokedError);
});

test("S17 calendar splits Shanghai midnight boundary, deduplicates completed days, and parses full month", async () => {
  // UTC 2026-10-31T15:30:00Z = 上海 2026-10-31 23:30 (10 月)
  assert.equal(formatCalendarMonth(new Date("2026-10-31T15:30:00Z"), "Asia/Shanghai"), "2026-10");
  // UTC 2026-10-31T16:30:00Z = 上海 2026-11-01 00:30 (11 月)
  assert.equal(formatCalendarMonth(new Date("2026-10-31T16:30:00Z"), "Asia/Shanghai"), "2026-11");

  assert.equal(shiftCalendarMonth("2026-01", -1), "2025-12");
  assert.equal(shiftCalendarMonth("2026-12", 1), "2027-01");
  assert.equal(formatCalendarMonthLabel("2026-11"), "2026 年 11 月");

  // 2026-11 有 30 天，2026-11-01 为周日（前导 6 个空格）
  const grid = buildCalendarMonthGrid("2026-11", ["2026-11-01", "2026-11-10", "2026-11-10"]);
  const dayCells = grid.filter((cell) => cell.dayNumber !== null);
  assert.equal(dayCells.length, 30);
  assert.equal(grid.length - dayCells.length, 6);
  assert.equal(dayCells.filter((cell) => cell.completed).length, 2);

  const fetchMock: FetchLike = async (url) => {
    assert.equal(url, "/api/v1/learning/calendar?childId=5&month=2026-11");
    return jsonResponse(200, envelope("OK", {
      childId: 5,
      month: "2026-11",
      timezoneId: "Asia/Shanghai",
      completedDays: ["2026-11-10", "2026-11-11"],
      completedDayCount: 2,
      days: Array.from({ length: 30 }, (_, idx) => {
        const d = `2026-11-${String(idx + 1).padStart(2, "0")}`;
        return { learningDay: d, completed: d === "2026-11-10" || d === "2026-11-11" };
      }),
    }));
  };
  const calendarApi = createLearningCalendarApi({ deviceToken: "dt.active", fetchImpl: fetchMock });
  const month = await calendarApi.getMonth(5, "2026-11");
  assert.equal(month.completedDayCount, 2);
  assert.deepEqual(month.completedDays, ["2026-11-10", "2026-11-11"]);
  assert.equal(month.days.length, 30);

  await assert.rejects(() => calendarApi.getMonth(5, "2026-13"), SyncRejectedError);
});

test("S16 and S17 pages respect UI boundaries and route registrations", () => {
  const pagesJson = JSON.parse(readFileSync(pagesJsonUrl, "utf8")) as { pages: Array<{ path: string }> };
  const routePaths = pagesJson.pages.map((p) => p.path);
  assert.equal(routePaths.includes("pages/parent/index"), true);
  assert.equal(routePaths.includes("pages/calendar/index"), true);

  const homePage = readFileSync(homePageUrl, "utf8");
  assert.equal((homePage.match(/<button\b/g) ?? []).length, 1);
  assert.equal(homePage.includes("@longpress"), true);
  assert.equal(homePage.includes("parentEntryVisible"), true);

  const parentPage = readFileSync(parentPageUrl, "utf8");
  assert.equal(parentPage.includes(":password=\"true\""), true);
  assert.equal(parentPage.includes("离线"), true);
  assert.equal(parentPage.includes("周报"), false);
  assert.equal(parentPage.includes("月报"), false);

  const calendarPage = readFileSync(calendarPageUrl, "utf8");
  assert.equal(calendarPage.includes("连续"), false);
  assert.equal(calendarPage.includes("时长"), false);
  assert.equal(calendarPage.includes("立即签到"), false);
});
