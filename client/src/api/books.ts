import { parseContentPackManifest, type ContentPackManifest } from "./content-packs";
import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { isRecord } from "../repositories/record-parse";
import { createDefaultStorage } from "../learning/prepared-task";

const CATALOG_KEY = "guoyu.book.current.v1";

interface BookItem {
  readonly pageId: string;
  readonly itemId: string;
  readonly pageNumber: number;
  readonly text: string;
  readonly image: string;
  readonly audio: string;
}

export interface PictureBook {
  readonly title: string;
  readonly titleZh: string;
  readonly pack: ContentPackManifest;
  readonly items: readonly BookItem[];
}

function parseBook(value: unknown): PictureBook | null {
  if (!isRecord(value) || typeof value.title !== "string" || typeof value.titleZh !== "string"
      || !Array.isArray(value.items) || !value.items.length) return null;
  const pack = parseContentPackManifest({
    packId: value.bookId, lessonId: value.bookId, version: value.version, lessonVersion: value.version,
    minAppVersion: "0.0.0", assets: value.assets,
  });
  if (!pack) return null;
  const files = new Map(pack.assets.map((item) => [item.path, item.mime]));
  const items: BookItem[] = [];
  for (const item of value.items) {
    if (!isRecord(item) || typeof item.itemId !== "string" || typeof item.pageId !== "string"
        || !/^[a-z0-9-]{1,64}$/.test(item.itemId) || !/^[a-z0-9-]{1,64}$/.test(item.pageId)
        || typeof item.pageNumber !== "number" || !Number.isSafeInteger(item.pageNumber) || item.pageNumber < 1
        || typeof item.text !== "string" || typeof item.image !== "string" || typeof item.audio !== "string"
        || !files.get(item.image)?.startsWith("image/") || !files.get(item.audio)?.startsWith("audio/")) return null;
    items.push({ pageId: item.pageId, itemId: item.itemId, pageNumber: item.pageNumber,
      text: item.text, image: item.image, audio: item.audio });
  }
  if (new Set(items.map((item) => item.itemId)).size !== items.length) return null;
  return { title: value.title, titleZh: value.titleZh, pack, items };
}

export function cachedPictureBook(): PictureBook | null {
  const stored = createDefaultStorage()?.getItem(CATALOG_KEY);
  try {
    return stored ? parseBook(JSON.parse(stored)) : null;
  } catch {
    return null;
  }
}

export async function fetchPictureBook(options: SyncHttpTransportOptions): Promise<PictureBook> {
  const value = await createApiRequest(options)("GET", "/api/v1/books/current");
  const book = parseBook(value);
  if (!book) throw new Error("绘本目录无效");
  return book;
}

export async function cachePictureBook(book: PictureBook): Promise<void> {
  createDefaultStorage()?.setItem(CATALOG_KEY, JSON.stringify({
    bookId: book.pack.packId, version: book.pack.version, assets: book.pack.assets,
    title: book.title, titleZh: book.titleZh, items: book.items,
  }));
}
