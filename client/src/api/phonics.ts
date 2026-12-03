import { parseContentPackManifest, type ContentPackManifest } from "./content-packs";
import { SyncRejectedError } from "./errors";
import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { createDefaultStorage } from "../learning/prepared-task";
import { isRecord } from "../repositories/record-parse";

const CATALOG_KEY = "guoyu.phonics.catalog.v1";
const ITEM_ID = /^[a-z0-9-]{1,64}$/;

export interface PhonicsOption {
  readonly optionId: string;
  readonly word: string;
  readonly image: string;
  readonly audio: string;
}

interface PhonicsItem {
  readonly itemId: string;
  readonly letter: string;
  readonly phoneme: string;
  readonly position: "INITIAL" | "FINAL";
  readonly audio: string;
  readonly correctOptionId: string;
  readonly options: readonly PhonicsOption[];
}

export interface PhonicsPractice {
  readonly pack: ContentPackManifest;
  readonly items: readonly PhonicsItem[];
}

function parseOption(value: unknown, files: ReadonlyMap<string, string>): PhonicsOption | null {
  if (!isRecord(value)) return null;
  const { optionId, word, image, audio } = value;
  if (typeof optionId !== "string" || !ITEM_ID.test(optionId)
      || typeof word !== "string" || !/^[a-z]{1,24}$/.test(word)
      || typeof image !== "string" || !files.get(image)?.startsWith("image/")
      || typeof audio !== "string" || !files.get(audio)?.startsWith("audio/")) return null;
  return { optionId, word, image, audio };
}

function parseItem(value: unknown, files: ReadonlyMap<string, string>): PhonicsItem | null {
  if (!isRecord(value)) return null;
  const { itemId, letter, phoneme, position, audio, correctOptionId } = value;
  if (typeof itemId !== "string" || !ITEM_ID.test(itemId) || typeof letter !== "string" || !/^[A-Z]$/.test(letter)
      || typeof phoneme !== "string" || !/^\/[^/\s]{1,8}\/$/.test(phoneme)
      || (position !== "INITIAL" && position !== "FINAL")
      || typeof audio !== "string" || !files.get(audio)?.startsWith("audio/")
      || typeof correctOptionId !== "string" || !Array.isArray(value.options) || value.options.length !== 3) return null;
  const options: PhonicsOption[] = [];
  for (const raw of value.options) {
    const option = parseOption(raw, files);
    if (!option || options.some((entry) => entry.optionId === option.optionId || entry.word === option.word)) return null;
    options.push(option);
  }
  if (!options.some((option) => option.optionId === correctOptionId)) return null;
  return { itemId, letter, phoneme, position, audio, correctOptionId, options };
}

export function parsePhonicsPractice(value: unknown): PhonicsPractice | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length !== 6) return null;
  const pack = parseContentPackManifest({
    packId: value.packId, lessonId: value.packId, version: value.version, lessonVersion: value.version,
    minAppVersion: "0.0.0", assets: value.assets,
  });
  if (!pack) return null;
  const files = new Map(pack.assets.map(({ path, mime }) => [path, mime]));
  const items: PhonicsItem[] = [];
  for (const raw of value.items) {
    const item = parseItem(raw, files);
    if (!item || items.some((entry) => entry.itemId === item.itemId)) return null;
    items.push(item);
  }
  return { pack, items };
}

export async function fetchPhonicsPractice(childId: number, options: SyncHttpTransportOptions): Promise<PhonicsPractice> {
  const value = await createApiRequest(options)("GET", `/api/v1/phonics/today?childId=${childId}`);
  const practice = parsePhonicsPractice(value);
  if (!practice) throw new SyncRejectedError("BAD_RESPONSE");
  return practice;
}

export function readCachedPhonicsPractice(): PhonicsPractice | null {
  try {
    const stored = createDefaultStorage()?.getItem(CATALOG_KEY);
    return stored ? parsePhonicsPractice(JSON.parse(stored)) : null;
  } catch {
    return null;
  }
}

export function cachePhonicsPractice(practice: PhonicsPractice): boolean {
  try {
    const storage = createDefaultStorage();
    if (!storage) return false;
    storage.setItem(CATALOG_KEY, JSON.stringify({
      packId: practice.pack.packId,
      version: practice.pack.version,
      assets: practice.pack.assets,
      items: practice.items,
    }));
    return true;
  } catch {
    return false;
  }
}
