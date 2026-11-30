import { parseDeviceBinding, type DeviceBinding } from "../api/device-learning";
import { createDefaultStorage, parsePreparedTodayTask, type PreparedTodayTask } from "./prepared-task";
import { createUuidV4, shanghaiLearningDay } from "./uuid";
import { isRecord } from "../repositories/record-parse";

const DEVICE_ID_KEY = "guoyu.deviceId.v1";
const SESSION_KEY = "guoyu.learningSession.v1";

export interface DeviceSession {
  readonly binding: DeviceBinding | null;
  readonly selectedChildId: number | null;
  readonly streamEpoch: string | null;
  readonly task: PreparedTodayTask | null;
}

export function readDeviceSession(): DeviceSession {
  const raw = createDefaultStorage()?.getItem(SESSION_KEY);
  const parsed: unknown = raw ? JSON.parse(raw) : null;
  if (!isRecord(parsed)) return { binding: null, selectedChildId: null, streamEpoch: null, task: null };
  const binding = parseDeviceBinding(parsed.binding);
  const selectedChildId = typeof parsed.selectedChildId === "number"
    && binding?.childIds.includes(parsed.selectedChildId) ? parsed.selectedChildId : null;
  const streamEpoch = typeof parsed.streamEpoch === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(parsed.streamEpoch)
    ? parsed.streamEpoch : null;
  const task = parsePreparedTodayTask(parsed.task);
  return { binding, selectedChildId, streamEpoch, task: task?.childId === selectedChildId ? task : null };
}

export function saveDeviceSession(session: DeviceSession): void {
  const storage = createDefaultStorage();
  if (!storage) throw new Error("当前设备无法保存配对信息");
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getOrCreateDeviceId(): string {
  const storage = createDefaultStorage();
  if (!storage) throw new Error("当前设备无法保存配对信息");
  const saved = storage.getItem(DEVICE_ID_KEY);
  if (saved && /^[0-9a-f-]{36}$/i.test(saved)) return saved;
  const deviceId = createUuidV4();
  storage.setItem(DEVICE_ID_KEY, deviceId);
  return deviceId;
}

export function readCurrentDayTask(now = new Date()): (PreparedTodayTask & { streamEpoch: string }) | null {
  const { binding, task, streamEpoch } = readDeviceSession();
  if (!binding || !task || !streamEpoch || task.learningDay !== shanghaiLearningDay(now)) return null;
  return { ...task, streamEpoch };
}
