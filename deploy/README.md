# deploy/ — 本机 Compose 与家庭局域网入口

S03 提供一套可检查的 Docker Compose：PostgreSQL 16、Spring Boot 服务端、Nginx 上的 H5 入口。家庭 NAS、可信 HTTPS 和恢复尚未验收。

操作步骤和健康检查示例见 [开发指南](../docs/development.md)。本文件说明这些文件实际做什么、哪些端口开着、哪些事情不能做。

## 当前文件

| 文件 | 作用 |
| --- | --- |
| [docker-compose.yml](docker-compose.yml) | 三个服务：`db`、`server`、`web` |
| [.env.example](.env.example) | 变量名和 `CHANGE_ME` 占位符。复制成 `.env` 后本地修改，`.env` 不入库 |
| [nginx/nginx.conf](nginx/nginx.conf) | H5、`/api/` 反代、`/media/` 只读素材 |
| [postgres/init/01-app-role.sh](postgres/init/01-app-role.sh) | 首次初始化时创建服务端使用的数据库角色 |
| [backup/backup.py](backup/backup.py) | 在本机 Compose 维护窗口生成并校验数据库、素材和私有录音备份 |
| [../server/Dockerfile](../server/Dockerfile) | 服务端镜像 |
| [../client/Dockerfile](../client/Dockerfile) | H5 镜像，构建时执行 `npm run build:h5` |

## 容器

| 服务 | 镜像 | 宿主机端口 | 持久化 |
| --- | --- | --- | --- |
| `db` | `postgres:16.15-alpine` | 不映射。容器内 5432 只在 Compose 网络 | 命名卷 `guoyu-postgres-data` |
| `server` | 本机构建 `guoyu-english-server:0.0.1` | 不映射。容器内 8080 | 媒体目录只读挂载 |
| `web` | 本机构建 `guoyu-english-web:0.0.1` | 默认 `127.0.0.1:8080` 转到容器 80 | 同一媒体目录只读挂载 |

`/volume/docker/guoyu-english` 只是说明「NAS 上会有一个数据目录」时的形状示例，不是当前用户的真实路径，Compose 里也没有写死它。数据库用 Docker 命名卷。媒体目录由 `MEDIA_HOST_DIR` 指向，本地默认是仓库的 `media-samples/`。

服务端通过环境变量 `DB_HOST=db`、`DB_PORT=5432`、`DB_NAME`、`DB_USER`、`DB_PASSWORD`、`MEDIA_ROOT=/data/media`、`GUOYU_BOOTSTRAP_CODE` 连接。这些名字和 `server/src/main/resources/application.yml` 一致。数据库引导账号 `POSTGRES_BOOTSTRAP_USER` 只在数据库容器第一次初始化时使用，服务端不拿它登录。`GUOYU_BOOTSTRAP_CODE` 是空库建家庭用的一次性引导码，和数据库引导账号不是一回事。

`/api/` 由 Nginx 原样转到 `server:8080`，请求 `/api/v1/system/health` 到达服务端时仍然是 `/api/v1/system/health`。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `HTTP_BIND` | 默认 `127.0.0.1`。局域网试用时改成 NAS 的局域网地址，不要用 `0.0.0.0` |
| `HTTP_PORT` | 默认 `8080`，只作为 HTTP 入口 |
| `POSTGRES_BOOTSTRAP_USER` | 容器内引导账号，默认 `postgres`，不要和 `DB_USER` 相同 |
| `POSTGRES_BOOTSTRAP_PASSWORD` | 引导口令。示例是 `CHANGE_ME` |
| `DB_NAME` | 默认 `guoyu_english` |
| `DB_USER` | 默认 `guoyu`。服务端只用这个账号 |
| `DB_PASSWORD` | 服务端口令。示例是 `CHANGE_ME` |
| `MEDIA_HOST_DIR` | 宿主机媒体目录，容器内只读挂到 `/data/media` |
| `TZ` | 默认 `Asia/Shanghai`，影响容器日志时钟。接口里的 `serverTime` 仍是 UTC |
| `SPRING_PROFILES_ACTIVE` | 默认 `prod`。仓库里没有单独的 `application-prod.yml` |
| `GUOYU_BOOTSTRAP_CODE` | 空库引导码。示例是 `CHANGE_ME`。留空则不能建家庭。不要写真实引导码或 PIN |

占位符原样出现在准备对局域网开放的配置里，说明还没改，不能那样启动。

## 启动

在 `deploy/` 目录：

```bash
cp .env.example .env
docker compose --env-file .env.example config >/tmp/guoyu-compose-config.txt
docker compose --env-file .env.example up -d --build
curl -sS http://127.0.0.1:8080/api/v1/system/health
```

`docker compose config` 会打印展开后的口令。用示例文件时只能看到 `CHANGE_ME`。已经写成真实口令之后，不要把这条命令的输出贴出去。

更完整的检查步骤、停机方式和升级注意在 [开发指南](../docs/development.md)。

## 安全边界

- 不对公网映射端口，不改路由器、UPnP、防火墙或 NAS 安全设置。
- 宿主机不监听 5432。客户端也不能直连数据库。
- 课程媒体目录以只读方式挂进 `server` 和 `web`。私有录音和删除控制卷只挂给 `server`。
- `.env`、真实口令、证书私钥、家庭地址不入库。
- 本机 HTTP 打开首页，不等于录音可用。录音和 Service Worker 仍要设备信任的 HTTPS。
- 不执行 `docker compose down -v`，除非明确知道这会删掉数据库卷，并且这只是一次还没有学习数据的本地试验。

## 私有录音

S20 的 Compose 给服务端挂载 `guoyu-recordings` 到 `/data/recordings`、`guoyu-recovery-control` 到 `/data/recovery-control`。默认每个儿童都关闭 NAS 录音同步。家长按儿童授权后，绑定设备可通过鉴权接口上传，读取和删除也需鉴权。Nginx 只代理 API，`/recordings/` 返回 404。录音请求上限为 6 MiB（含 multipart 开销），文件本身最多 5 MiB 和 30 秒。运行镜像内的 FFprobe 检查实际格式和时长。独立运行后端时可用 `RECORDING_ROOT`、`RECOVERY_CONTROL_ROOT` 和 `FFPROBE_PATH` 配置本地路径。 [录音接口](../docs/api/api-v1.md#s20-私有录音)

两个卷使用不同的持久化目录。挂载替代目录时给服务端运行用户 `10001:10001` 读写权限，并限制其他用户访问。删除控制卷必须保留最新版本，恢复旧数据库或录音卷时不能覆盖它。S22 负责恢复编排和恢复验收。

## 备份与恢复

S21 提供每日备份脚本。数据库、公开课程媒体和已授权私有录音在同一维护窗口备份，删除墓碑另存独立副本。默认保留 30 天。[执行和校验步骤](backup/README.md)

恢复尚未验证，由 S22 处理。Flyway 不能自动倒回旧结构。

## 资源

家庭单用户用 2 核 CPU、2–4 GB 内存可以起步。本阶段的服务端镜像把 Java 堆限制在容器内存的 75% 以内。这不是 NAS 上的实测容量。

S22 支持从 S21 备份[恢复到新项目](backup/README.md#s22-恢复到独立项目)。从 S23 之前的备份升级后，将当前发布的 `media-samples/book/little-cat-finds-home/v1/` 素材投放到目标媒体根目录的同名相对路径，保留备份引用的各历史版本。

升级至 S24 时，把 `media-samples/phonics/animals/v1/` 的 MP3 放入 `MEDIA_HOST_DIR` 下的 `phonics/animals/v1/`，并保留现有 `audio/animals/` 和 `image/animals/`。升级至 `V13`（v2 神经语音包）时，将 `audio/animals/v2/`、`audio/colors/v2/`、`audio/numbers/v2/`、`book/little-cat-finds-home/v2/`、`phonics/animals/v2/` 一并增量同步至 `MEDIA_HOST_DIR` 对应相对路径，不得删除已有 `v1` 文件。H5 校验的是发布文件的原始字节，复制动物 SVG 时需保留 LF 换行。
