import {
  bindSql,
  toSqlRow,
  type SqlExecutor,
  type SqlRow,
  type SqlScalar,
} from "./sql-executor";

/**
 * Android SQLite 适配。
 * 本文件没有在 Android 真机、模拟器或 HBuilderX 打包里执行过。
 * 单元测试注入 PlusSqliteBridge，底下用同一套 SQL，不能当作真机验收。
 */
export const ANDROID_SQLITE_DEVICE_VERIFIED = false;

export const ANDROID_SQLITE_DATABASE_NAME = "guoyu-english";

/** plus 的应用私有目录，不是 NAS 绝对路径。 */
export const ANDROID_SQLITE_DATABASE_PATH = "_doc/guoyu-english.db";

export interface PlusSqliteError {
  readonly code?: number | string;
  readonly message?: string;
}

export interface PlusSqliteOpenOptions {
  readonly name: string;
  readonly path: string;
  readonly success: () => void;
  readonly fail: (error: PlusSqliteError) => void;
}

export interface PlusSqliteExecuteOptions {
  readonly name: string;
  readonly sql: string;
  readonly success: () => void;
  readonly fail: (error: PlusSqliteError) => void;
}

export interface PlusSqliteSelectOptions {
  readonly name: string;
  readonly sql: string;
  readonly success: (rows: readonly unknown[]) => void;
  readonly fail: (error: PlusSqliteError) => void;
}

export interface PlusSqliteTransactionOptions {
  readonly name: string;
  readonly operation: "begin" | "commit" | "rollback";
  readonly success: () => void;
  readonly fail: (error: PlusSqliteError) => void;
}

export interface PlusSqliteCloseOptions {
  readonly name: string;
  readonly success: () => void;
  readonly fail: (error: PlusSqliteError) => void;
}

export interface PlusSqliteBridge {
  openDatabase(options: PlusSqliteOpenOptions): void;
  isOpenDatabase?(options: { name: string; path: string }): boolean;
  executeSql(options: PlusSqliteExecuteOptions): void;
  selectSql(options: PlusSqliteSelectOptions): void;
  transaction(options: PlusSqliteTransactionOptions): void;
  closeDatabase(options: PlusSqliteCloseOptions): void;
}

export function createAndroidSqliteExecutor(
  bridge: PlusSqliteBridge,
  databaseName: string = ANDROID_SQLITE_DATABASE_NAME,
  databasePath: string = ANDROID_SQLITE_DATABASE_PATH,
): SqlExecutor {
  let opening: Promise<void> | null = null;
  let closing: Promise<void> | null = null;
  let closed = false;
  let unusable = false;
  let transactionTail: Promise<void> = Promise.resolve();

  const ensureOpen = (): Promise<void> => {
    if (closed || unusable) {
      return Promise.reject(new Error("Android SQLite 当前不可用"));
    }
    if (!opening) {
      const reset = bridge.isOpenDatabase?.({ name: databaseName, path: databasePath })
        ? callClose(bridge, databaseName) : Promise.resolve();
      opening = reset.then(() => callOpen(bridge, databaseName, databasePath)).catch((error: unknown) => {
        opening = null;
        throw error;
      });
    }
    return opening;
  };

  return {
    async exec(sql: string): Promise<void> {
      await ensureOpen();
      await callExecute(bridge, databaseName, sql);
    },
    async run(sql: string, params: readonly SqlScalar[] = []): Promise<void> {
      await ensureOpen();
      await callExecute(bridge, databaseName, bindSql(sql, params));
    },
    async query(sql: string, params: readonly SqlScalar[] = []): Promise<readonly SqlRow[]> {
      await ensureOpen();
      const rows = await callSelect(bridge, databaseName, bindSql(sql, params));
      return rows.map((row) => toSqlRow(row));
    },
    transaction<T>(work: () => Promise<T>): Promise<T> {
      if (closing || closed) return Promise.reject(new Error("Android SQLite 已关闭"));
      const result = transactionTail.then(async () => {
        await ensureOpen();
        await callTransaction(bridge, databaseName, "begin");
        try {
          const value = await work();
          await callTransaction(bridge, databaseName, "commit");
          return value;
        } catch (error) {
          try {
            await callTransaction(bridge, databaseName, "rollback");
          } catch {
            // 事务边界未知。后续使用前要关闭旧连接，再打开同一个库。
            try {
              await callClose(bridge, databaseName);
              opening = null;
            } catch {
              unusable = true;
            }
          }
          throw error;
        }
      });
      transactionTail = result.then(() => undefined, () => undefined);
      return result;
    },
    close(): Promise<void> {
      if (!closing) {
        closing = transactionTail.then(async () => {
          await opening;
          if (opening) await callClose(bridge, databaseName);
          closed = true;
        });
      }
      return closing;
    },
  };
}

function callOpen(bridge: PlusSqliteBridge, name: string, path: string): Promise<void> {
  return new Promise((resolve, reject) => {
    bridge.openDatabase({
      name,
      path,
      success: () => {
        resolve();
      },
      fail: (error) => {
        reject(plusFailure(error));
      },
    });
  });
}

function callExecute(bridge: PlusSqliteBridge, name: string, sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    bridge.executeSql({
      name,
      sql,
      success: () => {
        resolve();
      },
      fail: (error) => {
        reject(plusFailure(error));
      },
    });
  });
}

function callSelect(bridge: PlusSqliteBridge, name: string, sql: string): Promise<readonly unknown[]> {
  return new Promise((resolve, reject) => {
    bridge.selectSql({
      name,
      sql,
      success: (rows) => {
        if (!Array.isArray(rows)) {
          reject(new Error("Android SQLite 查询结果无法识别"));
          return;
        }
        resolve(rows);
      },
      fail: (error) => {
        reject(plusFailure(error));
      },
    });
  });
}

function callTransaction(
  bridge: PlusSqliteBridge,
  name: string,
  operation: "begin" | "commit" | "rollback",
): Promise<void> {
  return new Promise((resolve, reject) => {
    bridge.transaction({
      name,
      operation,
      success: () => {
        resolve();
      },
      fail: (error) => {
        reject(plusFailure(error));
      },
    });
  });
}

function callClose(bridge: PlusSqliteBridge, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    bridge.closeDatabase({
      name,
      success: () => {
        resolve();
      },
      fail: (error) => {
        reject(plusFailure(error));
      },
    });
  });
}

function plusFailure(error: PlusSqliteError): Error {
  const code = typeof error?.code === "number" ? error.code : undefined;
  return new Error(code === undefined ? "Android SQLite 失败" : `Android SQLite 失败（${code}）`);
}
