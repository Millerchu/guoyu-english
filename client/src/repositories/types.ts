import type { StreakSnapshot } from "../api/rewards";

/**
 * 客户端仓储签名。字段只使用共享契约已经点名的标识。
 * S09 实现这些方法；未实现时必须失败，不能假装已经保存。
 */

export type LearningStepId =
  | "step-listen"
  | "step-speak"
  | "step-recognize"
  | "step-read"
  | "step-game";

export type EventStepId = LearningStepId | "step-book";

export type LearningEventType =
  "STEP_FINISHED" | "STEP_SKIPPED" | "GAME_FINISHED" | "QUESTION_ANSWERED" | "PRACTICE_FINISHED" | "BOOK_PAGE_READ";

export interface BookRead {
  readonly bookId: string;
  readonly bookVersion: number;
  readonly pageId: string;
  readonly itemId: string;
  readonly playbackId: string;
  readonly playbackResult: "ended";
  readonly startedAt: string;
  readonly sessionId: string;
  readonly readingCycleId?: string;
}

export interface ReplayEntry {
  readonly event: OutboxEntry;
  readonly receipt?: string;
}

export type LearningContext = "COURSE" | "FREE";

export interface QuestionSelection {
  readonly taskId: string;
  readonly questionId: string;
  readonly questionVersion: number;
  readonly lexemeId: string;
  readonly selectedOptionIds: readonly [string];
  readonly sessionId: string;
}

export interface QuestionAnswerPayload extends QuestionSelection {
  readonly activityType: "RECOGNIZE";
  readonly attemptGroupId: string;
  readonly attemptId: string;
  readonly attemptNo: number;
  readonly deviceActionSeq: number;
}

export type MicrophoneSkipReason = "MIC_PERMISSION_DENIED" | "MIC_UNAVAILABLE";

export interface LearningAction {
  readonly childId: number;
  readonly occurredAt: string;
  readonly eventId: string;
  readonly streamEpoch?: string;
  readonly eventType?: LearningEventType;
  readonly stepId: EventStepId;
  readonly targetId?: string;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly bookRead?: BookRead;
  readonly selection?: QuestionSelection & { readonly correct: boolean };
}

export interface EventSettlement {
  readonly receipt?: string;
  readonly streamEpoch: string;
  readonly commitCursor: string;
  readonly grantOutcomes: readonly { readonly grantKey: string; readonly status: "CONFIRMED"; readonly delta: number }[];
}

export type OutboxAckResult = "ACCEPTED" | "DUPLICATE" | "REJECTED";

/**
 * 待推送事件。eventId 由调用方在创建时给出，仓储和重试都不更换。
 * 保留动作发生时的儿童与 UTC 时间。
 */
export interface OutboxEntry {
  readonly childId: number;
  readonly occurredAt: string;
  readonly eventId: string;
  readonly eventType: LearningEventType;
  readonly stepId: EventStepId;
  readonly targetId?: string;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly bookRead?: BookRead;
  readonly payload?: QuestionAnswerPayload;
}

/**
 * Pull 变更按 JSON 落盘。S11 读取时校验服务端已实现的投影。
 */
export type SyncChange = Readonly<Record<string, unknown>>;

export interface LessonStep {
  readonly stepId: LearningStepId;
}

export interface LessonSnapshot {
  readonly lessonId: string;
  readonly version: number;
  readonly steps: readonly LessonStep[];
}

export interface LearningRepository {
  saveLearningAction(action: LearningAction): Promise<void>;
  listOutbox(limit: number, childIds?: readonly number[]): Promise<readonly OutboxEntry[]>;
  ackOutbox(eventId: string, result: OutboxAckResult, settlement?: EventSettlement, rejectionCode?: string, streamEpoch?: string): Promise<void>;
  savePullPage(changes: readonly SyncChange[], nextCursor: string, scope?: string): Promise<void>;
  getLesson(lessonId: string, version: number): Promise<LessonSnapshot>;
}

export interface TaskActivityItem {
  readonly stepId: LearningStepId;
  readonly targetId: string | null;
  readonly eventType?: "STEP_SKIPPED";
}

export interface TaskActivity {
  readonly items: readonly TaskActivityItem[];
  readonly pendingOutboxCount: number;
  readonly rejectedOutboxCount: number;
  readonly confirmedStars: number;
  readonly estimatedStars: number;
  readonly stickerGranted: boolean;
}

export interface RewardActivity {
  readonly confirmedStars: number;
  readonly estimatedStars: number;
  readonly streak: StreakSnapshot | null;
}

export interface ConnectedLearningRepository extends LearningRepository {
  countPendingOutbox(): Promise<number>;
  holdBeforeRecovery(nextEpoch?: string): Promise<void>;
  listReplayEntries(childIds: readonly number[], epoch: string): Promise<readonly ReplayEntry[]>;
  resolveReplay(eventId: string, epoch: string, receipt?: string): Promise<void>;
  readBookProgress(child: number, epoch: string, book: string, version: number, cycle?: string):
    Promise<{ items: readonly string[]; completed: boolean; rereadCount: number }>;
  readTaskActivity(childId: number, learningDay: string, streamEpoch?: string): Promise<TaskActivity>;
  readRewards(childId: number, streamEpoch?: string): Promise<RewardActivity>;
  readPullCursor(scope: string): Promise<string>;
}
