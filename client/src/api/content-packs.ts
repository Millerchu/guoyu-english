import { isRecord } from "../repositories/record-parse";
import { SyncRejectedError } from "./errors";
import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { encodeQuery } from "./query";

const PACKS_ENDPOINT = "/api/v1/content/packs";
const PACK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_NAME = /^\d+(?:\.\d+){2}$/;
const ASSET_PATH = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/;
const SHA256 = /^[0-9a-f]{64}$/;
const ASSET_MIME_TYPES = new Set([
  "image/svg+xml", "image/jpeg", "image/png", "image/webp", "audio/mpeg", "audio/mp4", "audio/ogg",
]);

export const MAX_CONTENT_PACK_BYTES = 300 * 1024 * 1024;

export interface ContentPackVersion {
  readonly packId: string;
  readonly version: number;
  readonly lessonId: string;
  readonly lessonVersion: number;
  readonly minAppVersion: string;
}

export interface ContentPackAsset {
  readonly path: string;
  readonly size: number;
  readonly sha256: string;
  readonly mime: string;
}

export interface ContentPackManifest extends ContentPackVersion {
  readonly assets: readonly ContentPackAsset[];
}

function isPositiveVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}

function isPackId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && PACK_ID.test(value);
}

function parseVersion(value: unknown): ContentPackVersion | null {
  if (!isRecord(value)) return null;
  const { packId, version, lessonId, lessonVersion, minAppVersion } = value;
  if (!isPackId(packId) || !isPackId(lessonId) || !isPositiveVersion(version) || !isPositiveVersion(lessonVersion)
      || typeof minAppVersion !== "string" || minAppVersion.length > 32 || !VERSION_NAME.test(minAppVersion)) {
    return null;
  }
  return { packId, version, lessonId, lessonVersion, minAppVersion };
}

function meetsMinimumAppVersion(appVersion: string, minimum: string): boolean {
  const appParts = (VERSION_NAME.test(appVersion) ? appVersion : "0.0.0").split(".").map(Number);
  const minimumParts = minimum.split(".").map(Number);
  for (let index = 0; index < 3; index++) {
    if (appParts[index] !== minimumParts[index]) return appParts[index]! > minimumParts[index]!;
  }
  return true;
}

export function parseContentPackManifest(value: unknown): ContentPackManifest | null {
  if (!isRecord(value) || !Array.isArray(value.assets) || value.assets.length === 0) return null;
  const descriptor = parseVersion(value);
  if (!descriptor) return null;

  const assets: ContentPackAsset[] = [];
  const paths = new Set<string>();
  let totalBytes = 0;
  for (const candidate of value.assets) {
    if (!isRecord(candidate)) return null;
    const { path, size, sha256, mime } = candidate;
    if (typeof path !== "string" || path.length > 255 || !ASSET_PATH.test(path) || path.includes("..")
        || paths.has(path) || typeof size !== "number" || !Number.isSafeInteger(size) || size < 1
        || typeof sha256 !== "string" || !SHA256.test(sha256)
        || typeof mime !== "string" || !ASSET_MIME_TYPES.has(mime)) {
      return null;
    }
    totalBytes += size;
    if (totalBytes > MAX_CONTENT_PACK_BYTES) return null;
    paths.add(path);
    assets.push({ path, size, sha256, mime });
  }
  return { ...descriptor, assets };
}

export function createContentPackApi(options: SyncHttpTransportOptions) {
  const request = createApiRequest(options);

  return {
    async findForLesson(
      childId: number, lessonId: string, lessonVersion: number, appVersion: string,
    ): Promise<ContentPackVersion | null> {
      const seenCursors = new Set<string>();
      const query: Record<string, string> = { childId: String(childId) };
      while (true) {
        const result = await request("GET", PACKS_ENDPOINT + "?" + encodeQuery(query));
        if (!isRecord(result) || !Array.isArray(result.packs)) throw new SyncRejectedError("BAD_RESPONSE");
        for (const item of result.packs) {
          const pack = parseVersion(item);
          if (!pack) throw new SyncRejectedError("BAD_RESPONSE");
          if (pack.lessonId === lessonId && pack.lessonVersion === lessonVersion
              && meetsMinimumAppVersion(appVersion, pack.minAppVersion)) return pack;
        }
        const cursor = result.nextCursor;
        if (cursor === null) return null;
        if (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 75 || seenCursors.has(cursor)) {
          throw new SyncRejectedError("BAD_RESPONSE");
        }
        seenCursors.add(cursor);
        query.cursor = cursor;
      }
    },
    async manifest(pack: ContentPackVersion): Promise<ContentPackManifest> {
      const result = parseContentPackManifest(await request("GET",
        PACKS_ENDPOINT + "/" + pack.packId + "/manifest?version=" + pack.version));
      if (!result || result.packId !== pack.packId || result.version !== pack.version
          || result.lessonId !== pack.lessonId || result.lessonVersion !== pack.lessonVersion
          || result.minAppVersion !== pack.minAppVersion) {
        throw new SyncRejectedError("BAD_RESPONSE");
      }
      return result;
    },
  };
}
