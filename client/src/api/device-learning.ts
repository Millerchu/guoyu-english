import { createApiRequest, type FetchLike, type SyncHttpTransportOptions } from "./sync-transport";
import { SyncRejectedError } from "./errors";
import { isRecord } from "../repositories/record-parse";
import { parsePreparedTodayTask } from "../learning/prepared-task";

export type DevicePlatform = "H5" | "ANDROID";

export interface DeviceBinding {
  readonly deviceId: string;
  readonly deviceToken: string;
  readonly childIds: readonly number[];
}

export function parseDeviceBinding(value: unknown): DeviceBinding | null {
  if (!isRecord(value) || typeof value.deviceId !== "string"
      || !/^[0-9a-f-]{36}$/i.test(value.deviceId) || typeof value.deviceToken !== "string"
      || !/^dt\.[A-Za-z0-9_-]{43}$/.test(value.deviceToken) || !Array.isArray(value.childIds)
      || value.childIds.length === 0) return null;
  const childIds: number[] = [];
  for (const id of value.childIds) {
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || childIds.includes(id)) return null;
    childIds.push(id);
  }
  return { deviceId: value.deviceId, deviceToken: value.deviceToken, childIds };
}

export function createDeviceLearningApi(options: SyncHttpTransportOptions) {
  const request = createApiRequest(options);
  return {
    async pair(pairCode: string, deviceId: string, platform: DevicePlatform): Promise<DeviceBinding> {
      const binding = parseDeviceBinding(await request("POST", "/api/v1/devices/pair",
        JSON.stringify({ pairCode, deviceId, platform })));
      if (!binding || binding.deviceId !== deviceId) throw new SyncRejectedError("BAD_RESPONSE");
      return binding;
    },
    async today(childId: number) {
      const result = await request("GET", `/api/v1/home/today?childId=${childId}`);
      const task = isRecord(result) ? parsePreparedTodayTask({ ...result, childId }) : null;
      if (!task) throw new SyncRejectedError("BAD_RESPONSE");
      return task;
    },
  };
}

export function devicePlatform(): DevicePlatform {
  // #ifdef APP-PLUS
  return "ANDROID";
  // #endif
  // #ifndef APP-PLUS
  return "H5";
  // #endif
}

export function nativeServerOrigin(platform: DevicePlatform): string {
  return platform === "ANDROID" ? (import.meta.env?.VITE_GUOYU_SERVER_ORIGIN ?? "").replace(/\/$/, "") : "";
}

export function isNativeServerOrigin(value: string): boolean {
  return /^https:\/\/(?:[a-z0-9.-]+|\[[0-9a-f:]+\])(?::[0-9]{1,5})?$/i.test(value);
}

const nativeRequest: FetchLike = (url, init) => new Promise((resolve, reject) => {
  uni.request({
    url,
    method: init.method === "POST" ? "POST" : init.method === "DELETE" ? "DELETE" : "GET",
    header: { ...init.headers },
    data: init.body,
    dataType: "text",
    timeout: 8_000,
    success: (response) => resolve({
      ok: response.statusCode >= 200 && response.statusCode < 300,
      status: response.statusCode,
      headers: {
        get: (name) => {
          const match = Object.entries(response.header ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
          return typeof match?.[1] === "string" ? match[1] : null;
        },
      },
      text: async () => typeof response.data === "string" ? response.data : JSON.stringify(response.data),
    }),
    fail: reject,
  });
});

export function platformApiOptions(platform: DevicePlatform, deviceToken?: string): SyncHttpTransportOptions {
  const baseUrl = nativeServerOrigin(platform);
  if (platform === "ANDROID" && !isNativeServerOrigin(baseUrl)) {
    throw new Error("请家长确认此安装包已配置可信的家庭服务地址");
  }
  return { baseUrl, deviceToken, fetchImpl: platform === "ANDROID" ? nativeRequest : undefined };
}
