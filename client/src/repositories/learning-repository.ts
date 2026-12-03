import {
  AckConflictError,
  EventIdReusedError,
  InjectedWriteFaultError,
  InvalidArgumentError,
  InvalidLearningActionError,
  LearningActionNotSavedError,
  LessonNotFoundError,
  OutboxEventNotFoundError,
  PullPageNotSavedError,
  StorageReadError,
} from "./errors";
import type { EstimatedStarRule } from "./local-database";
import { LOCAL_CURSOR_ID, type LocalDatabase, type LocalTransaction } from "./local-database";
import { shanghaiLearningDay } from "../learning/uuid";
import { pullScope, readRewardActivity, readTaskActivity } from "./task-activity";
import {
  isLearningEventType,
  isLearningStepId,
  isMicrophoneSkipReason,
  isRecord,
  parseCursor,
  readBookRead,
  parseLimit,
  parseOptionalToken,
  parseQuestionSelection,
  parseToken,
  lessonKeyOf,
  parseVersion,
  progressKeyOf,
  starKeyOf,
  UUID_PATTERN,
} from "./record-parse";
import type {
  BookRead,
  ReplayEntry,
  EventSettlement,
  LearningAction,
  LearningContext,
  LearningEventType,
  ConnectedLearningRepository,
  EventStepId,
  LessonSnapshot,
  MicrophoneSkipReason,
  OutboxAckResult,
  OutboxEntry,
  QuestionAnswerPayload,
  QuestionSelection,
  SyncChange,
} from "./types";

const PULL_PAGE_MAX_CHANGES = 500;
const PULL_CHANGE_MAX_JSON_BYTES = 256 * 1024;

interface ParsedAction {
  readonly childId: number;
  readonly occurredAt: string;
  readonly eventId: string;
  readonly eventType: LearningEventType;
  readonly stepId: EventStepId;
  readonly targetId: string | null;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly bookRead?: BookRead;
  readonly selection?: QuestionSelection & { readonly correct: boolean };
}

interface StoredPayload {
  readonly childId?: number;
  readonly occurredAt?: string;
  readonly stepId: EventStepId;
  readonly targetId: string | null;
  readonly eventType: LearningEventType;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly bookRead?: BookRead;
  readonly payload?: QuestionAnswerPayload;
}

export interface LearningRepositoryOptions {
  readonly now?: () => Date;
}

export function createLearningRepository(
  db: LocalDatabase,
  options: LearningRepositoryOptions = {},
): ConnectedLearningRepository {
  const now = options.now ?? (() => new Date());

  return {
    async saveLearningAction(action: LearningAction): Promise<void> {
      const parsed = parseLearningAction(action);
      try {
        await db.transaction("readwrite", async (tx) => {
          const existing = await tx.get("outbox", parsed.eventId);
          const journal = await tx.get("ackJournal", parsed.eventId);
          if (existing && !samePayload(existing, parsed)) {
            throw new EventIdReusedError();
          }
          if (journal && !samePayload(journal, parsed)) {
            throw new EventIdReusedError();
          }
          if (existing || journal) {
            return;
          }
          const day = shanghaiLearningDay(parsed.occurredAt);
          const prefix = parsed.childId + ":" + day + ":";
          if (parsed.stepId !== "step-book" && parsed.context !== "FREE" && (!parsed.selection || parsed.selection.correct)) {
            const progressKey = prefix + progressKeyOf(parsed.stepId, parsed.targetId);
            const priorProgress = await tx.get("progress", progressKey);
            const priorRejected = priorProgress && parsed.selection
              && (await tx.get("ackJournal", priorProgress.eventId))?.result === "REJECTED";
            if (!priorProgress || priorRejected
                || (priorProgress.eventType === "STEP_SKIPPED" && parsed.eventType === "STEP_FINISHED")) {
              await tx.put("progress", {
                progressKey,
                stepId: parsed.stepId,
                targetId: parsed.targetId,
                eventId: parsed.eventId,
                ...(parsed.eventType === "STEP_SKIPPED" ? { eventType: parsed.eventType } : {}),
              });
            }
          }
          const payload = parsed.selection ? await nextAnswerPayload(tx, parsed, parsed.selection) : undefined;
          const seq = (await maxOutboxSeq(tx)) + 1;
          await tx.put("outbox", {
            eventId: parsed.eventId,
            seq,
            childId: parsed.childId,
            occurredAt: parsed.occurredAt,
            stepId: parsed.stepId,
            targetId: parsed.targetId,
            eventType: parsed.eventType,
            ...(parsed.context ? { context: parsed.context } : {}),
            ...(parsed.reason ? { reason: parsed.reason } : {}),
            ...(payload ? { payload } : {}),
            ...(parsed.bookRead ? { bookRead: parsed.bookRead } : {}),
            status: "PENDING",
            createdAt: now().toISOString(),
          });
          const starRule = estimatedStarRuleFor(parsed);
          if (starRule !== null && parsed.targetId) {
            const estimateKey = prefix + starKeyOf(starRule, parsed.targetId);
            const priorStar = await tx.get("estimatedStar", estimateKey);
            if (!priorStar) {
              await tx.put("estimatedStar", {
                estimateKey,
                rule: starRule,
                targetId: parsed.targetId,
                eventId: parsed.eventId,
                state: "PENDING",
              });
            }
          }
        });
      } catch (error) {
        throw wrapSaveError(error);
      }
    },

    async listOutbox(limit: number, childIds?: readonly number[]): Promise<readonly OutboxEntry[]> {
      const parsedLimit = parseLimit(limit);
      let rows;
      try {
        rows = await db.transaction("readonly", (tx) => tx.list("outbox"));
      } catch (error) {
        throw new StorageReadError(error);
      }
      return rows
        .filter((row): row is typeof row & { childId: number; occurredAt: string } =>
          row.status === "PENDING" && row.childId !== undefined && row.occurredAt !== undefined
            && (!childIds || childIds.includes(row.childId)))
        .sort((left, right) => left.seq - right.seq || left.eventId.localeCompare(right.eventId))
        .slice(0, parsedLimit)
        .map(toOutboxEntry);
    },

    async ackOutbox(eventId: string, result: OutboxAckResult, settlement?: EventSettlement, rejectionCode?: string): Promise<void> {
      const parsedId = parseToken(eventId, "eventId", 80);
      const parsedResult = parseAckResult(result);
      try {
        await db.transaction("readwrite", async (tx) => {
          const row = await tx.get("outbox", parsedId);
          const journal = await tx.get("ackJournal", parsedId);
          if (journal && compatibleAck(journal.result, parsedResult)) {
            return;
          }
          if (journal) {
            throw new AckConflictError();
          }
          if (!row || row.status !== "PENDING") {
            throw new OutboxEventNotFoundError();
          }
          await tx.put("ackJournal", {
            eventId: row.eventId,
            result: parsedResult,
            settlementJson: settlement ? JSON.stringify(settlement)
              : rejectionCode ? JSON.stringify({ rejectionCode }) : undefined,
            childId: row.childId,
            occurredAt: row.occurredAt,
            stepId: row.stepId,
            targetId: row.targetId,
            eventType: row.eventType,
            ...(row.context ? { context: row.context } : {}),
            ...(row.reason ? { reason: row.reason } : {}),
            ...(row.payload ? { payload: row.payload } : {}),
            ...(row.bookRead ? { bookRead: row.bookRead } : {}),
            createdAt: row.createdAt,
            ackedAt: now().toISOString(),
          });
          if (parsedResult === "REJECTED") {
            await tx.put("outbox", { ...row, status: "REJECTED" });
            return;
          }
          await tx.delete("outbox", row.eventId);
        });
      } catch (error) {
        throw wrapAckError(error);
      }
    },

    async holdBeforeRecovery(): Promise<void> {
      return db.transaction("readwrite", async (tx) => {
        for (const row of await tx.list("outbox")) {
          if (row.status === "PENDING") await tx.put("outbox", { ...row, status: "HELD" });
        }
        for (const store of ["progress", "estimatedStar"] as const) {
          for (const row of await tx.list(store)) {
            await tx.delete(store, "progressKey" in row ? row.progressKey : row.estimateKey);
          }
        }
      });
    },

    async listReplayEntries(childIds, epoch): Promise<readonly ReplayEntry[]> {
      return db.transaction("readonly", async (tx) => {
        const [journal, outbox] = await Promise.all([tx.list("ackJournal"), tx.list("outbox")]);
        const cutoff = now().getTime() - 30 * 24 * 60 * 60 * 1000;
        const entries: ReplayEntry[] = [];
        for (const row of journal) {
          if (!hasReplayFields(row, childIds) || !row.settlementJson || row.result === "REJECTED"
              || Date.parse(row.ackedAt) < cutoff) continue;
          const settlement: unknown = JSON.parse(row.settlementJson);
          if (isRecord(settlement) && settlement.streamEpoch !== epoch && typeof settlement.receipt === "string") {
            entries.push({ event: toOutboxEntry(row), receipt: settlement.receipt });
          }
        }
        for (const row of outbox) {
          if (row.status === "HELD" && hasReplayFields(row, childIds) && Date.parse(row.occurredAt) >= cutoff) {
            entries.push({ event: toOutboxEntry(row) });
          }
        }
        return entries.sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt));
      });
    },

    async resolveReplay(eventId, epoch, receipt): Promise<void> {
      return db.transaction("readwrite", async (tx) => {
        const queued = await tx.get("outbox", eventId);
        const prior = await tx.get("ackJournal", eventId);
        const row = prior ?? queued;
        if (row && (!queued || queued.status === "HELD")) {
          const { childId, occurredAt, stepId, targetId, eventType, context, reason, payload, bookRead, createdAt } = row;
          await tx.put("ackJournal", { eventId, childId, occurredAt, stepId, targetId, eventType,
            context, reason, payload, bookRead, createdAt, ackedAt: now().toISOString(), result: "ACCEPTED",
            settlementJson: JSON.stringify({ streamEpoch: epoch, receipt }) });
          if (queued) await tx.delete("outbox", eventId);
        }
      });
    },

    async readBookProgress(child, epoch, book, version, cycle) {
      return db.transaction("readonly", async (tx) => {
        const [outbox, journal, changes] = await Promise.all([
          tx.list("outbox"), tx.list("ackJournal"), tx.list("pullChange"),
        ]);
        const items = new Set<string>();
        let completed = false;
        let rereadCount = 0;
        const scope = pullScope(epoch, child);
        for (const row of changes) {
          const stored: unknown = JSON.parse(row.json);
          if (!isRecord(stored) || stored.scope !== scope || !isRecord(stored.change)
              || stored.change.resource !== `book_progress:${book}:${version}`) continue;
          const value = stored.change.value;
          if (!isRecord(value) || !Array.isArray(value.itemIds)) continue;
          if (!cycle) for (const item of value.itemIds) if (typeof item === "string") items.add(item);
          completed = value.completed === true;
          if (typeof value.rereadCount === "number") rereadCount = value.rereadCount;
        }
        const local = [
          ...outbox.filter((row) => row.status === "PENDING"),
          ...journal.filter((row) => {
            const settlement: unknown = row.settlementJson ? JSON.parse(row.settlementJson) : null;
            return row.result !== "REJECTED" && isRecord(settlement) && settlement.streamEpoch === epoch;
          }),
        ];
        for (const row of local) {
          const item = row.bookRead;
          if (row.childId === child && item?.bookId === book && item.bookVersion === version
              && (!cycle || item.readingCycleId === cycle)) items.add(item.itemId);
        }
        return { items: [...items], completed, rereadCount };
      });
    },

    async savePullPage(changes: readonly SyncChange[], nextCursor: string, scope?: string): Promise<void> {
      const cursor = parseCursor(nextCursor);
      const page = encodePullChanges(changes);
      try {
        await db.transaction("readwrite", async (tx) => {
          const prior = scope ? await tx.get("pullCursor", scope) : undefined;
          const saved = prior ? BigInt(prior.nextCursor) : BigInt(0);
          if (scope && BigInt(cursor) <= saved && prior) return;
          let seq = await maxPullSeq(tx);
          for (const json of page) {
            if (scope) {
              const change: unknown = JSON.parse(json);
              if (!isRecord(change) || typeof change.seq !== "number" || !Number.isSafeInteger(change.seq)
                  || change.seq < 1 || BigInt(change.seq) > BigInt(cursor)) throw new InvalidArgumentError("seq");
              if (BigInt(change.seq) <= saved) continue;
            }
            seq += 1;
            const stored = scope ? JSON.stringify({ scope, change: JSON.parse(json) as unknown }) : json;
            await tx.put("pullChange", { seq, json: stored });
          }
          await tx.put("pullCursor", { id: scope ?? LOCAL_CURSOR_ID, nextCursor: cursor });
        });
      } catch (error) {
        throw wrapPullError(error);
      }
    },

    async readPullCursor(scope: string): Promise<string> {
      return db.transaction("readonly", async (tx) => (await tx.get("pullCursor", scope))?.nextCursor ?? "0");
    },

    async readTaskActivity(childId, learningDay, streamEpoch) {
      return db.transaction("readonly", (tx) => readTaskActivity(tx, childId, learningDay, streamEpoch));
    },

    async readRewards(childId, streamEpoch) {
      return db.transaction("readonly", (tx) => readRewardActivity(tx, childId, streamEpoch));
    },

    async getLesson(lessonId: string, version: number): Promise<LessonSnapshot> {
      const parsedId = parseToken(lessonId, "lessonId", 80);
      const parsedVersion = parseVersion(version);
      let row;
      try {
        row = await db.transaction("readonly", (tx) => tx.get("lesson", lessonKeyOf(parsedId, parsedVersion)));
      } catch (error) {
        throw new StorageReadError(error);
      }
      if (!row) {
        throw new LessonNotFoundError();
      }
      const steps = decodeLessonSteps(row.stepsJson);
      return {
        lessonId: row.lessonId,
        version: row.version,
        steps,
      };
    },
  };
}

function parseLearningAction(action: LearningAction): ParsedAction {
  if (!isRecord(action)) {
    throw new InvalidLearningActionError("学习动作无效，没有保存");
  }
  const eventId = parseToken(action.eventId, "eventId", 80);
  if (!UUID_PATTERN.test(eventId)) {
    throw new InvalidArgumentError("eventId");
  }
  const stepValue = action.stepId;
  if (typeof stepValue !== "string" || (stepValue !== "step-book" && !isLearningStepId(stepValue))) {
    throw new InvalidLearningActionError("步骤无效，没有保存");
  }
  const eventType = action.eventType === undefined ? "STEP_FINISHED" : action.eventType;
  if (!isLearningEventType(eventType)) {
    throw new InvalidLearningActionError("事件类型无效，没有保存");
  }
  const context = action.context;
  if (context !== undefined && context !== "COURSE" && context !== "FREE") {
    throw new InvalidLearningActionError("学习上下文无效，没有保存");
  }
  const targetId = parseOptionalToken(action.targetId, "targetId", 80);
  const reason = action.reason;
  if (eventType === "STEP_SKIPPED") {
    if (stepValue !== "step-speak" || targetId === null || !isMicrophoneSkipReason(reason)) {
      throw new InvalidLearningActionError("跳过录音记录无效，没有保存");
    }
  } else if (reason !== undefined) {
    throw new InvalidLearningActionError("跳过原因仅用于跳过录音，没有保存");
  }
  const selection = eventType === "QUESTION_ANSWERED" ? parseQuestionSelection(action.selection) : undefined;
  const correct = action.selection?.correct;
  if (selection && (stepValue !== "step-recognize" || context !== "COURSE"
      || selection.questionId !== targetId || typeof correct !== "boolean")) {
    throw new InvalidLearningActionError("作答记录无效，没有保存");
  }
  if (!selection && action.selection !== undefined) {
    throw new InvalidLearningActionError("选项仅用于作答记录，没有保存");
  }
  const bookRead = readBookRead({ ...action, targetId }, "learningAction");
  if ((stepValue === "step-book") !== (bookRead !== undefined)) {
    throw new InvalidLearningActionError("绘本点读记录无效，没有保存");
  }
  if (context === "FREE" && eventType !== "PRACTICE_FINISHED" && eventType !== "BOOK_PAGE_READ") {
    throw new InvalidLearningActionError("学习上下文无效，没有保存");
  }
  if (stepValue === "step-game") {
    const validGame = eventType === "GAME_FINISHED" && context === "COURSE";
    const validPractice = eventType === "PRACTICE_FINISHED" && context === "FREE";
    if (!(validGame || validPractice) || targetId === null) {
      throw new InvalidLearningActionError("小游戏记录无效，没有保存");
    }
  } else {
    if (eventType === "GAME_FINISHED" || eventType === "PRACTICE_FINISHED") {
      throw new InvalidLearningActionError("步骤与事件类型不匹配，没有保存");
    }
    if (stepValue === "step-speak" && targetId === null) {
      throw new InvalidLearningActionError("跟我说缺少句子，没有保存");
    }
    if (stepValue === "step-read" && targetId === null) {
      throw new InvalidLearningActionError("读一句缺少句子，没有保存");
    }
  }
  if (!Number.isSafeInteger(action.childId) || action.childId < 1) throw new InvalidArgumentError("childId");
  if (typeof action.occurredAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(action.occurredAt)
      || !Number.isFinite(Date.parse(action.occurredAt))) throw new InvalidArgumentError("occurredAt");
  const occurredAt = new Date(action.occurredAt).toISOString();
  if (occurredAt.slice(0, 19) !== action.occurredAt.slice(0, 19)) throw new InvalidArgumentError("occurredAt");
  return {
    eventId,
    childId: action.childId,
    occurredAt,
    eventType,
    stepId: stepValue,
    targetId,
    ...(context ? { context } : {}),
    ...(reason ? { reason } : {}),
    ...(bookRead ? { bookRead } : {}),
    ...(selection && typeof correct === "boolean" ? { selection: { ...selection, correct } } : {}),
  };
}

async function nextAnswerPayload(
  tx: LocalTransaction, action: ParsedAction, selection: QuestionSelection,
): Promise<QuestionAnswerPayload> {
  const [queued, acknowledged] = await Promise.all([tx.list("outbox"), tx.list("ackJournal")]);
  let previous: QuestionAnswerPayload | undefined;
  let lastSequence = 0;
  for (const row of [...queued, ...acknowledged]) {
    const payload = row.payload;
    if (!payload) continue;
    lastSequence = Math.max(lastSequence, payload.deviceActionSeq);
    if (row.childId === action.childId && payload.taskId === selection.taskId
        && payload.questionId === selection.questionId && payload.attemptNo > (previous?.attemptNo ?? 0)) {
      previous = payload;
    }
  }
  // 只把作答事实写入出站队列，即时判断留在本地。
  const { taskId, questionId, questionVersion, lexemeId, selectedOptionIds, sessionId } = selection;
  return {
    taskId, questionId, questionVersion, lexemeId, selectedOptionIds, sessionId,
    activityType: "RECOGNIZE",
    attemptGroupId: previous?.attemptGroupId ?? action.eventId,
    attemptId: action.eventId,
    attemptNo: (previous?.attemptNo ?? 0) + 1,
    deviceActionSeq: lastSequence + 1,
  };
}

function estimatedStarRuleFor(action: ParsedAction): EstimatedStarRule | null {
  if (action.stepId === "step-speak" && action.eventType === "STEP_FINISHED") {
    return "SPEAK_STAR";
  }
  if (action.stepId === "step-read") {
    return "READ_STAR";
  }
  if (action.stepId === "step-game" && action.context === "COURSE") {
    return "COURSE_GAME_STAR";
  }
  return null;
}

function parseAckResult(result: OutboxAckResult): OutboxAckResult {
  if (result !== "ACCEPTED" && result !== "DUPLICATE" && result !== "REJECTED") {
    throw new InvalidArgumentError("result");
  }
  return result;
}

function samePayload(record: StoredPayload, action: ParsedAction): boolean {
  return record.childId === action.childId && record.occurredAt === action.occurredAt &&
    record.eventType === action.eventType && record.stepId === action.stepId &&
    record.targetId === action.targetId && record.context === action.context && record.reason === action.reason
    && JSON.stringify(record.bookRead) === JSON.stringify(action.bookRead)
    && sameSelection(record.payload, action.selection);
}

function sameSelection(saved?: QuestionAnswerPayload, incoming?: QuestionSelection): boolean {
  if (!saved || !incoming) return saved === undefined && incoming === undefined;
  return saved.taskId === incoming.taskId && saved.questionId === incoming.questionId
    && saved.questionVersion === incoming.questionVersion && saved.lexemeId === incoming.lexemeId
    && saved.sessionId === incoming.sessionId && saved.selectedOptionIds[0] === incoming.selectedOptionIds[0];
}

function compatibleAck(saved: OutboxAckResult, incoming: OutboxAckResult): boolean {
  if (saved === incoming) {
    return true;
  }
  return isSuccessAck(saved) && isSuccessAck(incoming);
}

function isSuccessAck(result: OutboxAckResult): boolean {
  return result === "ACCEPTED" || result === "DUPLICATE";
}

function hasReplayFields<T extends { childId?: number; occurredAt?: string }>(
  row: T, childIds: readonly number[],
): row is T & { childId: number; occurredAt: string } {
  return row.childId !== undefined && row.occurredAt !== undefined && childIds.includes(row.childId);
}

function toOutboxEntry(record: {
  childId: number;
  occurredAt: string;
  eventId: string;
  eventType: LearningEventType;
  stepId: EventStepId;
  targetId: string | null;
  context?: LearningContext;
  reason?: MicrophoneSkipReason;
  payload?: QuestionAnswerPayload;
  bookRead?: BookRead;
}): OutboxEntry {
  const entry: OutboxEntry = {
    eventId: record.eventId,
    childId: record.childId,
    occurredAt: record.occurredAt,
    eventType: record.eventType,
    stepId: record.stepId,
    ...(record.context ? { context: record.context } : {}),
    ...(record.reason ? { reason: record.reason } : {}),
    ...(record.payload ? { payload: record.payload } : {}),
    ...(record.bookRead ? { bookRead: record.bookRead } : {}),
  };
  if (record.targetId !== null) {
    return { ...entry, targetId: record.targetId };
  }
  return entry;
}

async function maxOutboxSeq(tx: LocalTransaction): Promise<number> {
  const rows = await tx.list("outbox");
  return rows.reduce((max, row) => (row.seq > max ? row.seq : max), 0);
}

async function maxPullSeq(tx: LocalTransaction): Promise<number> {
  const rows = await tx.list("pullChange");
  return rows.reduce((max, row) => (row.seq > max ? row.seq : max), 0);
}

function encodePullChanges(changes: readonly SyncChange[]): readonly string[] {
  if (!Array.isArray(changes) || changes.length > PULL_PAGE_MAX_CHANGES) {
    throw new InvalidArgumentError("changes");
  }
  return changes.map((change) => {
    if (!isRecord(change)) {
      throw new InvalidArgumentError("changes");
    }
    assertJsonData(change);
    const json = JSON.stringify(change);
    if (typeof json !== "string" || json.length === 0 || json.length > PULL_CHANGE_MAX_JSON_BYTES) {
      throw new InvalidArgumentError("changes");
    }
    return json;
  });
}

function assertJsonData(value: unknown): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new InvalidArgumentError("changes");
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertJsonData(item);
    }
    return;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      assertJsonData(value[key]);
    }
    return;
  }
  throw new InvalidArgumentError("changes");
}

function decodeLessonSteps(stepsJson: string): LessonSnapshot["steps"] {
  const parsed = JSON.parse(stepsJson) as unknown;
  if (!Array.isArray(parsed)) {
    throw new StorageReadError(new LessonNotFoundError());
  }
  return parsed.map((stepId) => {
    if (typeof stepId !== "string" || !isLearningStepId(stepId)) {
      throw new StorageReadError(new LessonNotFoundError());
    }
    return { stepId };
  });
}

function wrapSaveError(error: unknown): Error {
  if (
    error instanceof EventIdReusedError ||
    error instanceof InvalidLearningActionError ||
    error instanceof InvalidArgumentError ||
    error instanceof LearningActionNotSavedError
  ) {
    return error;
  }
  return new LearningActionNotSavedError(error);
}

function wrapAckError(error: unknown): Error {
  if (
    error instanceof AckConflictError ||
    error instanceof OutboxEventNotFoundError ||
    error instanceof InvalidArgumentError ||
    error instanceof LearningActionNotSavedError
  ) {
    return error;
  }
  return new LearningActionNotSavedError(error);
}

function wrapPullError(error: unknown): Error {
  if (error instanceof InvalidArgumentError || error instanceof PullPageNotSavedError) {
    return error;
  }
  if (error instanceof InjectedWriteFaultError) {
    return new PullPageNotSavedError(error);
  }
  return new PullPageNotSavedError(error);
}
