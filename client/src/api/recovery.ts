import { devicePlatform, platformApiOptions } from "./device-learning";
import { createApiRequest, createSyncHttpTransport } from "./sync-transport";
import { parseParentSession, type ParentSession } from "./parent";
import { isRecord } from "../repositories/record-parse";
import type { ReplayEntry } from "../repositories/types";
import { toPushEvent } from "../sync/push-batch";

export async function redeemRecoveryCode(code: string, newPin: string): Promise<ParentSession> {
  const request = createApiRequest(platformApiOptions(devicePlatform()));
  const response = await request("POST", "/api/v1/parent/recovery", JSON.stringify({ code, newPin }));
  const session = parseParentSession(response);
  if (!session) throw new Error("恢复响应无效");
  return session;
}

export async function listRecoveryChildren(parentToken: string): Promise<readonly { id: number; nickname: string }[]> {
  const request = createApiRequest(platformApiOptions(devicePlatform(), parentToken));
  const response = await request("GET", "/api/v1/parent/children");
  if (!Array.isArray(response)) throw new Error("儿童列表响应无效");
  return response.map((row: unknown) => {
    if (!isRecord(row) || typeof row.childId !== "number" || !Number.isSafeInteger(row.childId)
        || row.childId < 1 || typeof row.nickname !== "string") throw new Error("儿童列表响应无效");
    return { id: row.childId, nickname: row.nickname };
  });
}

export async function issueRecoveryPairCode(parentToken: string, childIds: readonly number[]): Promise<string> {
  const request = createApiRequest(platformApiOptions(devicePlatform(), parentToken));
  const response = await request("POST", "/api/v1/parent/pair-codes", JSON.stringify({ childIds }));
  if (!isRecord(response) || typeof response.pairCode !== "string" || !/^[A-HJ-NP-Z2-9]{8}$/.test(response.pairCode)) {
    throw new Error("配对码响应无效");
  }
  return response.pairCode;
}

export async function replayApprovedEntries(
  parentToken: string, deviceToken: string, streamEpoch: string, entries: readonly ReplayEntry[],
): Promise<readonly { eventId: string; receipt?: string }[]> {
  const parent = createApiRequest(platformApiOptions(devicePlatform(), parentToken));
  const device = createApiRequest(platformApiOptions(devicePlatform(), deviceToken));
  const accepted: { eventId: string; receipt?: string }[] = [];
  for (let offset = 0; offset < entries.length; offset += 50) {
    const batch = entries.slice(offset, offset + 50).map(({ event, receipt }) =>
      ({ event: toPushEvent(event), receipt }));
    const summary = await parent("POST", "/api/v1/parent/recovery-replays", JSON.stringify({ streamEpoch, items: batch }));
    if (!Array.isArray(summary) || summary.length !== batch.length) throw new Error("恢复审核响应无效");
    const items = batch.flatMap((entry, index) => {
      const decision: unknown = summary[index];
      if (!isRecord(decision) || decision.eventId !== entry.event.eventId) throw new Error("恢复审核响应无效");
      return decision.code === "OK" && typeof decision.replayToken === "string"
        ? [{ ...entry, replayToken: decision.replayToken }] : [];
    });
    if (!items.length) continue;
    const result = await device("POST", "/api/v1/sync/replay", JSON.stringify({ streamEpoch, items }));
    if (!Array.isArray(result) || result.length !== items.length) throw new Error("恢复提交响应无效");
    for (const [index, reply] of result.entries()) {
      const value: unknown = reply;
      if (!isRecord(value) || value.eventId !== items[index].event.eventId) throw new Error("恢复提交响应无效");
      if ((value.status === "ACCEPTED" || value.status === "DUPLICATE") && value.streamEpoch === streamEpoch) {
        accepted.push({ eventId: items[index].event.eventId,
          receipt: typeof value.receipt === "string" ? value.receipt : items[index].receipt });
      }
    }
  }
  return accepted;
}

export function recoveryTransport(deviceToken: string) {
  return createSyncHttpTransport(platformApiOptions(devicePlatform(), deviceToken));
}
