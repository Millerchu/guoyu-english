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

S21 的演练涵盖备份生成和归档读取。

## S22 恢复到独立项目

备份运行时将接收凭据密钥、设备撤销标记及凭证代次同步到 `--control-dir`。这些材料和录音删除墓碑需要另外保护。备份清单可含控制密钥的 SHA-256 指纹，密钥本身只存于服务端控制卷和独立副本。另行复制最新控制卷，保留两次日备份之间的新撤销和新录音删除标记。受信控制材料缺失时保持维护状态。

恢复命令只接受新 Compose 项目。准备与源项目不同的容器名、卷名和端口，媒体指向仓库外的空目录，应用容器处于 `created` 状态，PostgreSQL 应用库为空。将源应用与其他写入器保持在维护状态，演练可以使用专门的测试源项目。恢复过程失败时保持目标服务停止，在新的空目标上重新执行。

```bash
docker compose -f /path/to/recovery-compose.yml up -d --wait db
docker compose -f /path/to/recovery-compose.yml create server
python3 deploy/backup/restore.py --compose-file /path/to/recovery-compose.yml restore \
  --backup /path/to/private-backups/guoyu-YYYYMMDDTHHMMSSZ-xxxxxxxx \
  --control-dir /path/to/private-control-copy
docker compose -f /path/to/recovery-compose.yml up -d --wait
```

脚本逐个校验备份文件，恢复 PostgreSQL 和媒体，合并最新录音删除标记并排除被删录音。缺失的录音标为 `MISSING`。随后轮换 `streamEpoch` 和 `authGeneration`、失效旧设备令牌和家长会话、消耗旧配对码，并为每个儿童写入新代次的奖励汇总。新代次客户端从游标 `0` 重建权威数据。使用目标项目对外提供服务前，核对最新撤销和删除标记、媒体及健康状态。

从应用主机的本地交互终端生成十分钟一次性恢复码。应用必须已启动并完成迁移。该命令也用于服务正常时所有管理凭证遗失的情况。

```bash
python3 deploy/backup/restore.py --compose-file /path/to/recovery-compose.yml issue-code
```

在设备配对页选择「使用本地恢复码」，设置新 PIN，选择儿童档案并重新配对原设备。重绑后进入家长中心，通过新 PIN 验证并按儿童确认补回本机记录。重放受原设备、绑定、逐项批准、事件年龄及已保留版本约束。设备使用过显式撤销的 ID 时，该 ID 的旧记录保留在本机。早于 S22 的 ACK 没有接收凭据，恢复库缺少对应冻结任务的判题事件可能需要人工核对。接收凭据不能恢复录音文件、已经丢失的端侧记录或备份中不存在的儿童档案。

默认保留策略和数据恢复时点见上文。使用测试项目验证后仍需在家庭 NAS 验收实际卷权限、定期备份、删录音和重新配对流程。
