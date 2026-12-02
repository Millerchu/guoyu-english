#!/usr/bin/env python3
"""Create and verify a private backup from a local Guoyu Compose project."""

import argparse
import csv
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import signal
import stat
import subprocess
import tarfile
import tempfile
from uuid import uuid4


REPOSITORY = Path(__file__).resolve().parents[2]
UUID_NAME = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
TOMBSTONE = re.compile(UUID_NAME + r"\.deleted")
RECOVERY_FILE = re.compile(r"receipt-key|" + UUID_NAME + r"\.revoked")
RECORDING = re.compile(UUID_NAME + r"\.audio")
MEDIA_KEY = re.compile(r"[a-z0-9][a-z0-9._-]*(?:/[a-z0-9][a-z0-9._-]*)*")
BACKUP_NAME = re.compile(r"guoyu-(\d{8}T\d{6}Z)-[0-9a-f]{8}")
SHA256 = re.compile(r"[0-9a-f]{64}")
NAME_TIME = "%Y%m%dT%H%M%SZ"
CHUNK_SIZE = 1024 * 1024
MEDIA_ROOT = "/data/media"
RECORDING_ROOT = "/data/recordings"
CONTROL_ROOT = "/data/recovery-control"
MEDIA_QUERY = """
    SELECT storage_key, size_bytes, sha256 FROM media_asset
    UNION
    SELECT storage_key, size_bytes, sha256 FROM content_pack_asset
    ORDER BY 1
"""
RECORDING_QUERY = """
    SELECT CASE WHEN storage_key = recording_id::text || '.audio' THEN storage_key END,
           size_bytes, sha256 FROM speech_record WHERE state = 'READY'
    ORDER BY 1
"""


class BackupError(Exception):
    pass


def run(command, description, **options):
    try:
        return subprocess.run(command, check=True, stderr=subprocess.DEVNULL, **options)
    except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        raise BackupError(description) from error


def inspect(container, template):
    return run(["docker", "inspect", "--format", template, container],
               "无法检查 Docker 容器", stdout=subprocess.PIPE, text=True, timeout=30).stdout.strip()


def container_id(compose, service):
    ids = run([*compose, "ps", "--all", "--quiet", service], "无法读取 Compose 服务状态",
              stdout=subprocess.PIPE, text=True, timeout=30).stdout.splitlines()
    if len(ids) != 1 or not re.fullmatch(r"[0-9a-f]{12,64}", ids[0]):
        raise BackupError(f"需要一个已创建的 {service} 容器")
    return inspect(ids[0], "{{.Id}}")


def overlaps(first, second):
    return first.is_relative_to(second) or second.is_relative_to(first)


def mounted_paths(container):
    return {mount["Destination"]: Path(mount["Source"]).resolve()
            for mount in json.loads(inspect(container, "{{json .Mounts}}")) if mount.get("Source")}


def validate_destinations(backup, control, database_id, server):
    server_mounts = mounted_paths(server)
    if not {MEDIA_ROOT, RECORDING_ROOT, CONTROL_ROOT}.issubset(server_mounts):
        raise BackupError("服务端缺少媒体、私有录音或删除控制挂载")
    sources = [REPOSITORY, *mounted_paths(database_id).values(), *server_mounts.values()]
    if overlaps(backup, control) or any(overlaps(destination, source)
                                        for destination in (backup, control) for source in sources):
        raise BackupError("备份目录和独立控制副本必须相互分离，且与源码、数据库及媒体挂载分离")
    for destination in (backup, control):
        destination.mkdir(parents=True, mode=0o700, exist_ok=True)
        if destination.stat().st_mode & 0o077:
            raise BackupError("备份目录和独立控制目录必须仅供所有者访问，请检查目录权限")


@contextmanager
def exclusive_lock(path):
    fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_mode & 0o077:
            raise BackupError("备份锁文件必须归当前执行用户所有")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise BackupError("已有备份正在运行") from error
        yield
    finally:
        os.close(fd)


@contextmanager
def maintenance(compose, server):
    was_running = inspect(server, "{{.State.Running}}") == "true"
    try:
        if was_running:
            run([*compose, "stop", "--timeout", "60", "server"],
                "进入备份维护窗口失败", stdout=subprocess.DEVNULL, timeout=90)
        if inspect(server, "{{.State.Running}}") != "false":
            raise BackupError("应用服务仍在运行，无法获取一致备份")
        yield inspect(server, "{{.State.StartedAt}}")
    finally:
        if was_running:
            run([*compose, "start", "--wait", "--wait-timeout", "120", "server"],
                "应用服务恢复失败，请检查 Compose 中 server 的状态", stdout=subprocess.DEVNULL, timeout=140)


def database(db, command, description, **options):
    client = 'export PGPASSWORD="$DB_PASSWORD"\nexec "$@" -w -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME"'
    return run(["docker", "exec", "-i", db, "sh", "-ec", client, "sh", *command], description, **options)


def expected_files(db, query, allowed_key):
    output = database(db, ["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-c", f"COPY ({query}) TO STDOUT CSV"],
                      "读取数据库文件清单失败", stdout=subprocess.PIPE, encoding="utf-8").stdout
    expected = {}
    for path, size, sha256 in csv.reader(io.StringIO(output)):
        value = (int(size), sha256)
        if (not allowed_key.fullmatch(path) or ".." in path or value[0] <= 0 or not SHA256.fullmatch(sha256)
                or (path in expected and expected[path] != value)):
            raise BackupError("数据库文件清单含无效路径或冲突的摘要")
        expected[path] = value
    return expected


def file_digest(stream, out=None):
    digest = hashlib.sha256()
    size = 0
    while True:
        chunk = stream.read(CHUNK_SIZE)
        if not chunk:
            return size, digest.hexdigest()
        digest.update(chunk)
        size += len(chunk)
        if out is not None:
            out.write(chunk)


def manifest_entry(relative, size, sha256):
    return {"path": relative, "sizeBytes": size, "sha256": sha256}


def dump_database(db, staging):
    dump = staging / "database.dump"
    with dump.open("xb") as output:
        database(db, ["pg_dump", "--format=custom", "--no-owner", "--no-acl"],
                 "PostgreSQL 导出失败", stdout=output)
        sync_file(output)
    with dump.open("rb") as backup:
        run(["docker", "exec", "-i", db, "pg_restore", "--exit-on-error", "--file=/dev/null"],
            "备份文件无法通过 pg_restore 读取校验", stdin=backup, stdout=subprocess.DEVNULL)
    with dump.open("rb") as backup:
        return manifest_entry(dump.name, *file_digest(backup))


def sync_file(file):
    file.flush()
    os.fsync(file.fileno())


def sync_directory(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def checked_copy(source, destination, expected):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("xb") as output:
        actual = file_digest(source, output)
        if expected is not None and actual != expected:
            raise BackupError("媒体或录音的字节数或 SHA-256 与数据库清单不符")
        sync_file(output)
    return actual


def copy_archive(server, root, staging, prefix, expected=None, names=TOMBSTONE):
    """Read the stopped container's mounts without extracting unlisted files or links."""
    pending = None if expected is None else expected.copy()
    entries = {}
    with subprocess.Popen(["docker", "cp", f"{server}:{root}/.", "-"], stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as process:
        try:
            with tarfile.open(fileobj=process.stdout, mode="r|") as archive:
                for member in archive:
                    relative = PurePosixPath(member.name).as_posix()
                    check = expected.get(relative) if expected is not None else None
                    if pending is None:
                        if not names.fullmatch(relative):
                            continue
                    elif check is None:
                        continue
                    if not member.isfile() or relative in entries or (check is not None and member.size != check[0]):
                        raise BackupError("备份源包含重复、非普通文件或字节数不符的条目")
                    path = f"{prefix}/{relative}"
                    with archive.extractfile(member) as source:
                        entries[relative] = manifest_entry(path, *checked_copy(source, staging / path, check))
                    if pending is not None:
                        del pending[relative]
            while process.stdout.read(CHUNK_SIZE):
                pass
            if process.wait() != 0 or pending:
                raise BackupError(f"读取 {prefix} 失败，或缺少数据库清单中的文件")
        except BaseException:
            process.terminate()
            raise
    return entries


def mirror_recovery_control(db, server, staging, control):
    entries = copy_archive(server, CONTROL_ROOT, staging, "recovery", names=RECOVERY_FILE)
    for name, entry in entries.items():
        mirror = control / name
        source = staging / entry["path"]
        if name == "receipt-key" and entry["sizeBytes"] != 32:
            raise BackupError("接收凭据密钥长度无效")
        if not mirror.exists() and not mirror.is_symlink():
            with tempfile.NamedTemporaryFile(dir=control, prefix=".copy-") as partial:
                with source.open("rb") as captured:
                    shutil.copyfileobj(captured, partial)
                sync_file(partial)
                os.link(partial.name, mirror)
        if mirror.is_symlink() or not mirror.is_file() or mirror.read_bytes() != source.read_bytes():
            raise BackupError("独立恢复控制副本与当前密钥或撤销记录冲突")
    if "receipt-key" in entries:
        current = database(db, ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-c",
                           "SELECT auth_generation FROM family_account"],
                           "无法读取凭证代次", stdout=subprocess.PIPE, encoding="ascii").stdout.strip()
        if current:
            target = control / "auth-generation"
            if target.is_symlink():
                raise BackupError("凭证代次副本必须为普通文件")
            previous = int(target.read_text(encoding="ascii")) if target.exists() else 0
            if int(current) < previous:
                raise BackupError("当前凭证代次落后于独立控制副本")
            with tempfile.NamedTemporaryFile(dir=control, prefix=".generation-", delete=False) as partial:
                temporary = Path(partial.name)
                try:
                    partial.write((current + "\n").encode("ascii"))
                    sync_file(partial)
                    temporary.replace(target)
                finally:
                    temporary.unlink(missing_ok=True)
    sync_directory(control)
    if entries:
        shutil.rmtree(staging / "recovery")
    return entries.get("receipt-key", {}).get("sha256")


def merge_tombstones(staging, control, tombstones):
    # The external copy is append-only. Older backups can have fewer markers than this directory.
    for name, entry in tombstones.items():
        mirror = control / name
        if not mirror.exists() and not mirror.is_symlink():
            with tempfile.NamedTemporaryFile(dir=control, prefix=".copy-") as partial:
                with (staging / entry["path"]).open("rb") as source:
                    shutil.copyfileobj(source, partial)
                sync_file(partial)
                os.link(partial.name, mirror)
    sync_directory(control)

    for mirror in control.iterdir():
        name = mirror.name
        if not TOMBSTONE.fullmatch(name):
            continue
        if not mirror.is_file() or mirror.is_symlink():
            raise BackupError("独立删除控制副本含非普通文件")
        with mirror.open("rb") as source:
            captured = tombstones.get(name)
            if captured is None:
                path = f"tombstones/{name}"
                tombstones[name] = manifest_entry(path, *checked_copy(source, staging / path, None))
            elif file_digest(source) != (captured["sizeBytes"], captured["sha256"]):
                raise BackupError("删除控制副本与当前墓碑内容冲突，已保留独立副本")


def publish_backup(staging, destination, project, when, files, control_fingerprint=None):
    manifest_path = staging / "manifest.json"
    manifest = {"formatVersion": 1, "project": project, "createdAtUtc": when.strftime(NAME_TIME),
                "files": sorted(files, key=lambda entry: entry["path"])}
    if control_fingerprint:
        manifest["controlFingerprint"] = control_fingerprint
    encoded = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    # Sync directories after their contents and before publishing the completed backup.
    for path, data in ((manifest_path, encoded), (staging / "manifest.sha256",
                                                  f"{hashlib.sha256(encoded).hexdigest()}  manifest.json\n".encode())):
        with path.open("xb") as output:
            output.write(data)
            sync_file(output)
    for directory, _, _ in os.walk(staging, topdown=False):
        sync_directory(directory)
    staging.rename(destination)
    sync_directory(destination.parent)


def prune(directory, project, keep_days, now, latest):
    cutoff = now - timedelta(days=keep_days)
    count = 0
    for previous in directory.iterdir():
        matched = BACKUP_NAME.fullmatch(previous.name)
        if previous == latest or matched is None or previous.is_symlink() or not previous.is_dir():
            continue
        try:
            when = datetime.strptime(matched[1], NAME_TIME).replace(tzinfo=timezone.utc)
            if when >= cutoff:
                continue
            encoded = (previous / "manifest.json").read_bytes()
            seal = (previous / "manifest.sha256").read_text(encoding="ascii")
            manifest = json.loads(encoded)
        except (OSError, ValueError):
            continue
        if (isinstance(manifest, dict) and manifest.get("formatVersion") == 1 and manifest.get("project") == project
                and manifest.get("createdAtUtc") == matched[1]
                and seal == f"{hashlib.sha256(encoded).hexdigest()}  manifest.json\n"):
            shutil.rmtree(previous)
            count += 1
    return count


def backup(args):
    compose_file = args.compose_file.resolve(strict=True)
    compose = ["docker", "compose", "--project-directory", str(compose_file.parent), "-f", str(compose_file)]
    if args.env_file:
        compose.extend(["--env-file", str(args.env_file.resolve(strict=True))])
    if args.project_name:
        compose.extend(["--project-name", args.project_name])
    database_id = container_id(compose, "db")
    server = container_id(compose, "server")
    project = inspect(server, '{{index .Config.Labels "com.docker.compose.project"}}')
    backup_root = args.backup_dir.resolve()
    control = args.control_dir.resolve()
    validate_destinations(backup_root, control, database_id, server)

    server_lock = Path("/tmp") / f"guoyu-backup-{server}.lock"
    with exclusive_lock(server_lock), exclusive_lock(backup_root / ".backup.lock"), exclusive_lock(control / ".control.lock"):
        staging = Path(tempfile.mkdtemp(dir=backup_root, prefix=".staging-"))
        try:
            with maintenance(compose, server) as started_at:
                when = datetime.now(timezone.utc)
                final = backup_root / f"guoyu-{when.strftime(NAME_TIME)}-{uuid4().hex[:8]}"
                files = [dump_database(database_id, staging)]
                media = expected_files(database_id, MEDIA_QUERY, MEDIA_KEY)
                audio = expected_files(database_id, RECORDING_QUERY, RECORDING)
                fingerprint = mirror_recovery_control(database_id, server, staging, control)
                tombstones = copy_archive(server, CONTROL_ROOT, staging, "tombstones")
                merge_tombstones(staging, control, tombstones)
                audio = {f"audio/{name}": check for name, check in audio.items()
                         if name.removesuffix(".audio") + ".deleted" not in tombstones}
                files.extend(tombstones.values())
                files.extend(copy_archive(server, MEDIA_ROOT, staging, "media", media).values())
                files.extend(copy_archive(server, RECORDING_ROOT, staging, "recordings", audio).values())
                if (inspect(server, "{{.State.Running}}") != "false"
                        or inspect(server, "{{.State.StartedAt}}") != started_at):
                    raise BackupError("备份期间服务被启动，已放弃发布这份备份")
                publish_backup(staging, final, project, when, files, fingerprint)
        finally:
            if staging.exists():
                shutil.rmtree(staging)
        removed = prune(backup_root, project, args.keep_days, when, final)
        print(f"备份完成 {final.name}，已验证 {len(files)} 个文件，清理 {removed} 份过期备份。")


def interrupt(_signum, _frame):
    raise BackupError("备份收到停止信号")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backup-dir", required=True, type=Path, help="私有备份目录")
    parser.add_argument("--control-dir", required=True, type=Path, help="独立、仅追加的删除控制副本目录")
    parser.add_argument("--compose-file", type=Path, default=REPOSITORY / "deploy/docker-compose.yml")
    parser.add_argument("--env-file", type=Path)
    parser.add_argument("--project-name")
    parser.add_argument("--keep-days", type=int, default=30)
    args = parser.parse_args()
    if args.keep_days < 1:
        parser.error("--keep-days 必须大于 0")
    os.umask(0o077)
    signal.signal(signal.SIGTERM, interrupt)
    signal.signal(signal.SIGINT, interrupt)
    try:
        backup(args)
    except BackupError as error:
        parser.exit(1, f"备份未正常结束：{error}\n")
    except (OSError, OverflowError, ValueError, tarfile.TarError):
        parser.exit(1, "备份未正常结束：目录、文件或归档无法读取或写入，请检查权限、容量和 Docker 状态。\n")


if __name__ == "__main__":
    main()
