/**
 * 生成 RFC 4122 UUID v4。
 * 在非安全上下文（如内网普通 HTTP）下不依赖 crypto.randomUUID，回退到 getRandomValues。
 */
export function createUuidV4(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * 按 Asia/Shanghai (UTC+8) 计算学习日 YYYY-MM-DD，与服务端和仓储保持同一口径。
 */
export function shanghaiLearningDay(utcIsoOrDate: string | Date): string {
  const millis = typeof utcIsoOrDate === "string" ? Date.parse(utcIsoOrDate) : utcIsoOrDate.getTime();
  if (!Number.isFinite(millis)) {
    throw new Error("无效的时间值");
  }
  return new Date(millis + 8 * 3600_000).toISOString().slice(0, 10);
}
