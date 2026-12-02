# S21 每日备份

在运行果语 Compose 的主机上执行。需要 Linux 或 macOS、Python 3.9+、Docker Compose v2 或兼容版本。脚本使用数据库容器自带的 `pg_dump` 和 `pg_restore`，从容器环境读取数据库配置。运行期间会暂时停止 `server`，保持 `db` 运行，结束后恢复原先运行的 `server` 并等待健康检查。

备份目录和独立删除控制目录需要相互分离，也要在源码、数据库、媒体及其他服务挂载之外。使用支持文件锁、硬链接和目录同步的本地文件系统。已有目录权限须为 `0700` 或更严。家庭环境宜将至少一份备份保存在另一块卷或外部受保护存储。备份包含儿童学习数据和私有录音，限制访问权限并加密外部副本。

## 运行

在仓库根目录执行。将两个目录替换为主机上的私有路径。脚本默认读取 `deploy/docker-compose.yml` 及其 `.env`，首次本机试验可显式指定 `.env.example`。使用不同的 Compose 文件或项目名时，传入对应的 `--compose-file` 和 `--project-name`。

```bash
python3 deploy/backup/backup.py \
  --backup-dir /path/to/private-backups \
  --control-dir /path/to/private-control-copy
```

将同一命令填入主机的计划任务，例如每天本地时间 01:30。给脚本和目录使用绝对路径，以能访问该 Compose 项目的用户运行。计划任务需保留退出码和标准错误，以便通知备份失败。选择低使用时段，并暂停其他媒体发布任务、直接写库任务及其他会写入录音卷的进程，保持维护窗口内的文件和数据库稳定。

默认保留最近 30 天的备份，可以用 `--keep-days` 修改。每次验证完成并恢复应用服务后，才清理同一 Compose 项目已完成且超期的备份。删除控制副本单独保留，备份轮转不删除其中的墓碑。上一份成功备份保留至新备份通过校验。备份过程中断后，如果 `server` 仍停止，使用同一 Compose 项目运行 `docker compose start --wait server`，然后复查健康状态。

## 备份内容

| 路径 | 内容 |
| --- | --- |
| `database.dump` | PostgreSQL custom 格式的数据库一致性导出。脚本用 `pg_restore` 完整读取归档并将生成的 SQL 写入 `/dev/null` |
| `media/` | 数据库媒体和资源包清单引用的文件，保留原相对路径，逐项核对字节数和 SHA-256 |
| `recordings/audio/` | 已授权上传且处于 `READY` 的录音，逐项核对元数据。排除暂存文件、无元数据的文件和已有删除墓碑的录音 |
| `tombstones/` | 用于核对本次录音快照的删除墓碑，合并当前服务中的标记与独立目录中已保存的标记 |
| `manifest.json`、`manifest.sha256` | 清单含项目名、UTC 备份时间，以及每个文件的 `path`、`sizeBytes` 和小写 `sha256`。另存清单摘要用于检查意外损坏 |

文件校验完成并生成清单后，脚本将暂存目录改名为 `guoyu-<UTC时间>-<随机后缀>`。目录名使用 `YYYYMMDDTHHMMSSZ` 时间格式。在备份目录内，可以用 `sha256sum -c manifest.sha256`（Linux）或 `shasum -a 256 -c manifest.sha256`（macOS）检查清单摘要。各文件的校验值记录在清单中。

独立控制目录中的 `.deleted` 文件按 UUID 追加。同名标记内容有冲突时，保留已有副本并报告失败。用 NAS 的文件复制功能另行保护当前 `/data/recovery-control`，以覆盖两次日备份之间的新删除。未来恢复旧备份必须保留并应用最新控制材料，备份中的历史墓碑目录用于该时点的核对。已删除录音的字节可能留在更早的备份中，直至备份到期。

S21 验证备份生成和归档可读。实际恢复、新同步代次和凭证轮换由 S22 验证。家庭 NAS 尚未验收。
