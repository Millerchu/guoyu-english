import { InvalidArgumentError, StorageCorruptError } from "./errors";
import type { EstimatedStarRule } from "./local-database";
import type {
  AckJournalRecord,
  EstimatedStarRecord,
  LessonRecord,
  LocalRecords,
  LocalStoreName,
  OutboxRecord,
  ProgressRecord,
  PullChangeRecord,
  PullCursorRecord,
} from "./local-database";
import type { BookRead, EventStepId, LearningContext, LearningEventType, LearningStepId, MicrophoneSkipReason, OutboxAckResult, QuestionAnswerPayload, QuestionSelection } from "./types";

const STEP_IDS: readonly LearningStepId[] = [
  "step-listen",
  "step-speak",
  "step-recognize",
  "step-read",
  "step-game",
];

const EVENT_TYPES: readonly LearningEventType[] = ["STEP_FINISHED", "STEP_SKIPPED", "GAME_FINISHED", "QUESTION_ANSWERED", "PRACTICE_FINISHED", "BOOK_PAGE_READ"];

const STAR_RULES: readonly EstimatedStarRule[] = [
  "SPEAK_STAR",
  "READ_STAR",
  "COURSE_GAME_STAR",
];

const ACK_RESULTS: readonly OutboxAckResult[] = ["ACCEPTED", "DUPLICATE", "REJECTED"];

const OUTBOX_STATUSES: readonly OutboxRecord["status"][] = ["PENDING", "HELD", ...ACK_RESULTS];

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TOKEN = /^[A-Za-z0-9._:-]+$/;

const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseToken(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength || !TOKEN.test(value)) {
    throw new InvalidArgumentError(field);
  }
  return value;
}

export function parseOptionalToken(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return parseToken(value, field, maxLength);
}

export function parseLimit(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new InvalidArgumentError("limit");
  }
  return value;
}

export function parseVersion(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > 10000) {
    throw new InvalidArgumentError("version");
  }
  return value;
}

export function parseCursor(value: unknown): string {
  return parseToken(value, "cursor", 256);
}

export function isLearningStepId(value: string): value is LearningStepId {
  return STEP_IDS.some((stepId) => stepId === value);
}

export function isLearningEventType(value: unknown): value is LearningEventType {
  return typeof value === "string" && EVENT_TYPES.some((item) => item === value);
}

export function isMicrophoneSkipReason(value: unknown): value is MicrophoneSkipReason {
  return value === "MIC_PERMISSION_DENIED" || value === "MIC_UNAVAILABLE";
}

function isStarRule(value: unknown): value is EstimatedStarRule {
  return typeof value === "string" && STAR_RULES.some((item) => item === value);
}

function readOptionalContext(source: Record<string, unknown>, store: string): LearningContext | undefined {
  const value = source.context;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (value === "COURSE" || value === "FREE") {
    return value;
  }
  throw new StorageCorruptError(store);
}

export function parseQuestionSelection(value: unknown): QuestionSelection {
  if (!isRecord(value) || !Array.isArray(value.selectedOptionIds) || value.selectedOptionIds.length !== 1) {
    throw new InvalidArgumentError("selectedOptionIds");
  }
  const optionId = parseToken(value.selectedOptionIds[0], "selectedOptionIds", 80);
  const sessionId = parseToken(value.sessionId, "sessionId", 36);
  if (!optionId.startsWith("opt-") || optionId.length === 4 || !UUID_PATTERN.test(sessionId)) {
    throw new InvalidArgumentError("questionAnswer");
  }
  return {
    taskId: parseToken(value.taskId, "taskId", 100),
    questionId: parseToken(value.questionId, "questionId", 80),
    questionVersion: parseVersion(value.questionVersion),
    lexemeId: parseToken(value.lexemeId, "lexemeId", 80),
    selectedOptionIds: [optionId],
    sessionId,
  };
}

function readAnswer(source: Record<string, unknown>, store: string): QuestionAnswerPayload | undefined {
  if (source.eventType !== "QUESTION_ANSWERED" && source.payload == null) return undefined;
  const payload = readRecord(source.payload, store);
  const attemptGroupId = readToken(payload, "attemptGroupId", store, 36);
  const attemptId = readToken(payload, "attemptId", store, 36);
  if (source.eventType !== "QUESTION_ANSWERED" || source.context !== "COURSE"
      || source.stepId !== "step-recognize" || source.targetId !== payload.questionId
      || payload.activityType !== "RECOGNIZE" || !UUID_PATTERN.test(attemptGroupId) || !UUID_PATTERN.test(attemptId)) {
    throw new StorageCorruptError(store);
  }
  try {
    return {
      ...parseQuestionSelection(payload),
      activityType: "RECOGNIZE",
      attemptGroupId,
      attemptId,
      attemptNo: readPositiveInt(payload, "attemptNo", store),
      deviceActionSeq: readPositiveInt(payload, "deviceActionSeq", store),
    };
  } catch {
    throw new StorageCorruptError(store);
  }
}

export function readBookRead(source: Record<string, unknown>, store: string): BookRead | undefined {
  if (source.eventType !== "BOOK_PAGE_READ") {
    if (source.bookRead == null) return undefined;
    throw new StorageCorruptError(store);
  }
  const item = readRecord(source.bookRead, store);
  const bookId = readToken(item, "bookId", store, 64);
  const bookVersion = readPositiveInt(item, "bookVersion", store);
  const pageId = readToken(item, "pageId", store, 64);
  const itemId = readToken(item, "itemId", store, 64);
  const playbackId = readToken(item, "playbackId", store, 36);
  const sessionId = readToken(item, "sessionId", store, 36);
  const startedAt = readUtcTime(item, "startedAt", store);
  const readingCycleId = item.readingCycleId == null ? undefined : readToken(item, "readingCycleId", store, 36);
  if (source.stepId !== "step-book" || source.context !== "FREE" || source.targetId !== itemId
      || source.eventId !== playbackId || item.playbackResult !== "ended" || !UUID_PATTERN.test(playbackId)
      || !UUID_PATTERN.test(sessionId) || (readingCycleId !== undefined && !UUID_PATTERN.test(readingCycleId))
      || ![bookId, pageId, itemId].every((id) => /^[a-z0-9-]+$/.test(id))
      || typeof source.occurredAt !== "string" || !(Date.parse(startedAt) < Date.parse(source.occurredAt))) {
    throw new StorageCorruptError(store);
  }
  return { bookId, bookVersion, pageId, itemId, playbackId, playbackResult: "ended",
    startedAt, sessionId, ...(readingCycleId ? { readingCycleId } : {}) };
}

function readSkipReason(source: Record<string, unknown>, store: string): MicrophoneSkipReason | undefined {
  if (source.eventType === "STEP_SKIPPED") {
    if (source.stepId === "step-speak" && typeof source.targetId === "string" && isMicrophoneSkipReason(source.reason)) {
      return source.reason;
    }
  } else if (source.reason == null) {
    return undefined;
  }
  throw new StorageCorruptError(store);
}

function isOutboxStatus(value: unknown): value is OutboxRecord["status"] {
  return typeof value === "string" && OUTBOX_STATUSES.some((item) => item === value);
}

function isAckResult(value: unknown): value is OutboxAckResult {
  return typeof value === "string" && ACK_RESULTS.some((item) => item === value);
}

function readRecord(value: unknown, store: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new StorageCorruptError(store);
  }
  return value;
}

function readToken(source: Record<string, unknown>, key: string, store: string, maxLength: number): string {
  const value = source[key];
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength || !TOKEN.test(value)) {
    throw new StorageCorruptError(store);
  }
  return value;
}

function readNullableToken(
  source: Record<string, unknown>,
  key: string,
  store: string,
  maxLength: number,
): string | null {
  const value = source[key];
  if (value === null) {
    return null;
  }
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength || !TOKEN.test(value)) {
    throw new StorageCorruptError(store);
  }
  return value;
}

function readEventStepId(source: Record<string, unknown>, store: string): EventStepId {
  return source.stepId === "step-book" ? "step-book" : readStepId(source, store);
}

function readStepId(source: Record<string, unknown>, store: string): LearningStepId {
  const value = source.stepId;
  if (typeof value !== "string" || !isLearningStepId(value)) {
    throw new StorageCorruptError(store);
  }
  return value;
}

function readPositiveInt(source: Record<string, unknown>, key: string, store: string): number {
  const value = source[key];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new StorageCorruptError(store);
  }
  return value;
}

function readUtcTime(source: Record<string, unknown>, key: string, store: string): string {
  const value = source[key];
  if (typeof value !== "string" || !UTC_TIME.test(value)) {
    throw new StorageCorruptError(store);
  }
  return value;
}

export function progressKeyOf(stepId: LearningStepId, targetId: string | null): string {
  return targetId === null ? stepId : `${stepId}:${targetId}`;
}

export function lessonKeyOf(lessonId: string, version: number): string {
  return `${lessonId}:${version}`;
}

export function starKeyOf(rule: EstimatedStarRule, targetId: string): string {
  return `${rule}:${targetId}`;
}

export function speakStarKey(targetId: string): string {
  return starKeyOf("SPEAK_STAR", targetId);
}

export function parseProgressRecord(value: unknown): ProgressRecord {
  const source = readRecord(value, "progress");
  const stepId = readStepId(source, "progress");
  const targetId = readNullableToken(source, "targetId", "progress", 80);
  const eventId = readToken(source, "eventId", "progress", 80);
  const progressKey = readToken(source, "progressKey", "progress", 180);
  if (!matchesScopedKey(progressKey, progressKeyOf(stepId, targetId))) {
    throw new StorageCorruptError("progress");
  }
  const eventType = source.eventType;
  if (eventType === undefined) {
    return { progressKey, stepId, targetId, eventId };
  }
  if (eventType !== "STEP_SKIPPED" || stepId !== "step-speak" || targetId === null) {
    throw new StorageCorruptError("progress");
  }
  return { progressKey, stepId, targetId, eventId, eventType };
}

function actionContext(source: Record<string, unknown>, store: string) {
  if (source.childId == null || source.occurredAt == null) return {};
  return { childId: readPositiveInt(source, "childId", store), occurredAt: readUtcTime(source, "occurredAt", store) };
}

function matchesScopedKey(key: string, suffix: string): boolean {
  if (key === suffix) return true; // S09 已保存的旧索引。
  const prefix = key.slice(0, key.length - suffix.length);
  return key.endsWith(suffix) && /^[1-9]\d*:\d{4}-\d{2}-\d{2}:$/.test(prefix);
}

export function parseOutboxRecord(value: unknown): OutboxRecord {
  const source = readRecord(value, "outbox");
  const status = source.status;
  if (!isOutboxStatus(status)) {
    throw new StorageCorruptError("outbox");
  }
  if (!isLearningEventType(source.eventType)) {
    throw new StorageCorruptError("outbox");
  }
  const context = readOptionalContext(source, "outbox");
  const reason = readSkipReason(source, "outbox");
  const payload = readAnswer(source, "outbox");
  const bookRead = readBookRead(source, "outbox");
  return {
    ...actionContext(source, "outbox"),
    ...(context ? { context } : {}),
    ...(reason ? { reason } : {}),
    ...(payload ? { payload } : {}),
    ...(bookRead ? { bookRead } : {}),
    eventId: readToken(source, "eventId", "outbox", 80),
    seq: readPositiveInt(source, "seq", "outbox"),
    stepId: readEventStepId(source, "outbox"),
    targetId: readNullableToken(source, "targetId", "outbox", 80),
    eventType: source.eventType,
    status,
    createdAt: readUtcTime(source, "createdAt", "outbox"),
  };
}

export function parseEstimatedStarRecord(value: unknown): EstimatedStarRecord {
  const source = readRecord(value, "estimatedStar");
  if (!isStarRule(source.rule) || source.state !== "PENDING") {
    throw new StorageCorruptError("estimatedStar");
  }
  const targetId = readToken(source, "targetId", "estimatedStar", 80);
  const estimateKey = readToken(source, "estimateKey", "estimatedStar", 180);
  if (!matchesScopedKey(estimateKey, starKeyOf(source.rule, targetId))) {
    throw new StorageCorruptError("estimatedStar");
  }
  return {
    estimateKey,
    rule: source.rule,
    targetId,
    eventId: readToken(source, "eventId", "estimatedStar", 80),
    state: "PENDING",
  };
}

export function parsePullChangeRecord(value: unknown): PullChangeRecord {
  const source = readRecord(value, "pullChange");
  const json = source.json;
  if (typeof json !== "string" || json.length === 0 || json.length > 256 * 1024) {
    throw new StorageCorruptError("pullChange");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new StorageCorruptError("pullChange");
  }
  if (!isRecord(parsed)) {
    throw new StorageCorruptError("pullChange");
  }
  return {
    seq: readPositiveInt(source, "seq", "pullChange"),
    json,
  };
}

export function parsePullCursorRecord(value: unknown): PullCursorRecord {
  const source = readRecord(value, "pullCursor");
  return {
    id: readToken(source, "id", "pullCursor", 200),
    nextCursor: readToken(source, "nextCursor", "pullCursor", 256),
  };
}

export function parseLessonRecord(value: unknown): LessonRecord {
  const source = readRecord(value, "lesson");
  const lessonId = readToken(source, "lessonId", "lesson", 80);
  const version = readPositiveInt(source, "version", "lesson");
  const lessonKey = readToken(source, "lessonKey", "lesson", 120);
  if (lessonKey !== lessonKeyOf(lessonId, version)) {
    throw new StorageCorruptError("lesson");
  }
  const stepsJson = source.stepsJson;
  if (typeof stepsJson !== "string") {
    throw new StorageCorruptError("lesson");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stepsJson) as unknown;
  } catch {
    throw new StorageCorruptError("lesson");
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new StorageCorruptError("lesson");
  }
  for (const step of parsed) {
    if (typeof step !== "string" || !isLearningStepId(step)) {
      throw new StorageCorruptError("lesson");
    }
  }
  return { lessonKey, lessonId, version, stepsJson };
}

export function parseAckJournalRecord(value: unknown): AckJournalRecord {
  const source = readRecord(value, "ackJournal");
  const result = source.result;
  if (!isAckResult(result)) {
    throw new StorageCorruptError("ackJournal");
  }
  if (!isLearningEventType(source.eventType)) {
    throw new StorageCorruptError("ackJournal");
  }
  const context = readOptionalContext(source, "ackJournal");
  const reason = readSkipReason(source, "ackJournal");
  const payload = readAnswer(source, "ackJournal");
  const bookRead = readBookRead(source, "ackJournal");
  return {
    ...actionContext(source, "ackJournal"),
    ...(context ? { context } : {}),
    ...(reason ? { reason } : {}),
    ...(payload ? { payload } : {}),
    ...(bookRead ? { bookRead } : {}),
    settlementJson: typeof source.settlementJson === "string" ? source.settlementJson : undefined,
    eventId: readToken(source, "eventId", "ackJournal", 80),
    result,
    stepId: readEventStepId(source, "ackJournal"),
    targetId: readNullableToken(source, "targetId", "ackJournal", 80),
    eventType: source.eventType,
    createdAt: readUtcTime(source, "createdAt", "ackJournal"),
    ackedAt: readUtcTime(source, "ackedAt", "ackJournal"),
  };
}

export function parseStoreValue<K extends LocalStoreName>(store: K, value: unknown): LocalRecords[K] {
  switch (store) {
    case "progress":
      return parseProgressRecord(value) as LocalRecords[K];
    case "outbox":
      return parseOutboxRecord(value) as LocalRecords[K];
    case "estimatedStar":
      return parseEstimatedStarRecord(value) as LocalRecords[K];
    case "pullChange":
      return parsePullChangeRecord(value) as LocalRecords[K];
    case "pullCursor":
      return parsePullCursorRecord(value) as LocalRecords[K];
    case "lesson":
      return parseLessonRecord(value) as LocalRecords[K];
    case "ackJournal":
      return parseAckJournalRecord(value) as LocalRecords[K];
    default: {
      const neverStore: never = store;
      throw new StorageCorruptError(String(neverStore));
    }
  }
}
