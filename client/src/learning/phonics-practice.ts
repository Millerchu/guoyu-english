import type { PhonicsPractice } from "../api/phonics";
import { readDeviceSession } from "./device-session";
import { createDefaultStorage } from "./prepared-task";

export interface PhonicsScope {
  readonly deviceId: string;
  readonly deviceToken: string;
  readonly childId: number;
}

export function currentPhonicsScope(): PhonicsScope | null {
  try {
    const { binding, selectedChildId } = readDeviceSession();
    return binding && selectedChildId !== null
      ? { deviceId: binding.deviceId, deviceToken: binding.deviceToken, childId: selectedChildId } : null;
  } catch {
    return null;
  }
}

export function isCurrentPhonicsScope(scope: PhonicsScope): boolean {
  const current = currentPhonicsScope();
  return current?.deviceId === scope.deviceId && current.deviceToken === scope.deviceToken && current.childId === scope.childId;
}

function progressKey(scope: PhonicsScope, practice: PhonicsPractice): string {
  return `guoyu.phonics.progress.v1:${scope.deviceId}:${scope.childId}:${practice.pack.packId}:${practice.pack.version}`;
}

export function readPhonicsProgress(scope: PhonicsScope, practice: PhonicsPractice): number {
  try {
    const raw = createDefaultStorage()?.getItem(progressKey(scope, practice));
    const answered = raw ? Number(raw) : 0;
    return Number.isInteger(answered) && answered >= 0 && answered <= practice.items.length ? answered : 0;
  } catch {
    return 0;
  }
}

export function savePhonicsProgress(scope: PhonicsScope, practice: PhonicsPractice, answered: number): boolean {
  if (!Number.isInteger(answered) || answered < 0 || answered > practice.items.length
      || !isCurrentPhonicsScope(scope)) return false;
  try {
    const storage = createDefaultStorage();
    if (!storage) return false;
    storage.setItem(progressKey(scope, practice), String(answered));
    return true;
  } catch {
    return false;
  }
}
