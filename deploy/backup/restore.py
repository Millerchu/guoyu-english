#!/usr/bin/env python3
"""Restore a Guoyu S21 backup into a fresh, stopped Compose project."""

import argparse
from datetime import datetime
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
from uuid import UUID, uuid4

from backup import (
    BackupError, CONTROL_ROOT, MEDIA_ROOT, MEDIA_KEY, RECORDING_ROOT, RECORDING, RECOVERY_FILE, REPOSITORY,
    SHA256, TOMBSTONE, checked_copy, container_id, database, exclusive_lock, file_digest, inspect, mounted_paths,
    overlaps, run, sync_directory,
)

APP_UID = 10001
SQL_OPTIONS = ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"]


def sql(db, script):
    return database(db, SQL_OPTIONS, "数据库恢复命令失败", input=script, text=True,
                    stdout=subprocess.PIPE).stdout.strip()


def verify_backup(source):
    raw = (source / "manifest.json").read_bytes()
    seal = (source / "manifest.sha256").read_text(encoding="ascii")
    if seal != f"{hashlib.sha256(raw).hexdigest()}  manifest.json\n":
        raise BackupError("备份清单摘要不匹配")
    manifest = json.loads(raw)
    if manifest["formatVersion"] != 1 or not isinstance(manifest["files"], list):
        raise BackupError("备份格式不支持")
    result = {}
    for item in manifest["files"]:
        name = item["path"]
        directory, _, key = name.partition("/")
        valid = name == "database.dump" or (
            directory == "media" and MEDIA_KEY.fullmatch(key) and ".." not in key
            or directory == "recordings" and key.startswith("audio/") and RECORDING.fullmatch(key[6:])
            or directory == "tombstones" and TOMBSTONE.fullmatch(key)
        )
        if not valid or name in result or not SHA256.fullmatch(item["sha256"]) or item["sizeBytes"] <= 0:
            raise BackupError("备份文件清单格式不可信")
        file = source / name
        if file.resolve() != file or not file.is_file():
            raise BackupError("备份文件缺失，或含符号链接")
        with file.open("rb") as stream:
            if file_digest(stream) != (item["sizeBytes"], item["sha256"]):
                raise BackupError("备份文件的字节数或 SHA-256 不匹配")
        result[name] = item
    if "database.dump" not in result:
        raise BackupError("备份缺少数据库归档")
    return manifest, result


def install_archive(container, root, files, audio=False):
    # 目标卷属 UID 10001。通过 tar 保留权限，避免容器重新启动后无法访问。
    with tempfile.TemporaryFile() as stream:
        with tarfile.open(fileobj=stream, mode="w") as archive:
            if audio:
                directory = tarfile.TarInfo("audio")
                directory.type = tarfile.DIRTYPE
                directory.mode = 0o700
                directory.uid = APP_UID
                directory.gid = APP_UID
                archive.addfile(directory)
            for name, file in sorted(files.items()):
                entry = tarfile.TarInfo(name)
                entry.uid = APP_UID
                entry.gid = APP_UID
                entry.mode = 0o600
                if isinstance(file, bytes):
                    entry.size = len(file)
                    archive.addfile(entry, io.BytesIO(file))
                else:
                    entry.size = file.stat().st_size
                    with file.open("rb") as source:
                        archive.addfile(entry, source)
        stream.seek(0)
        run(["docker", "cp", "-a", "-", f"{container}:{root}"], "写入恢复目标卷失败",
            stdin=stream, stdout=subprocess.DEVNULL)


def require_empty_volume(container, root):
    with tempfile.TemporaryFile() as stream:
        run(["docker", "cp", f"{container}:{root}/.", "-"], "无法读取恢复目标卷",
            stdout=stream, timeout=60)
        stream.seek(0)
        with tarfile.open(fileobj=stream) as archive:
            if any(PurePosixPath(entry.name) != PurePosixPath(".") for entry in archive):
                raise BackupError("恢复目标的录音卷和控制卷必须为空")


def select_control(control, source, entries, fingerprint):
    if not control.is_dir() or control.stat().st_mode & 0o077:
        raise BackupError("请提供仅所有者可读的最新独立控制目录")
    key = control / "receipt-key"
    generation = control / "auth-generation"
    if any(file.is_symlink() or not file.is_file() for file in (key, generation)) or key.stat().st_size != 32:
        raise BackupError("最新恢复控制材料缺失，目标应继续保持维护状态")
    if fingerprint is not None and hashlib.sha256(key.read_bytes()).hexdigest() != fingerprint:
        raise BackupError("备份清单与独立恢复控制密钥不属于同一家庭")
    live_generation = int(generation.read_text(encoding="ascii"))
    if not 0 < live_generation < 2_147_483_647:
        raise BackupError("恢复控制副本的凭证代次无效")
    files = {}
    for path in control.iterdir():
        if RECOVERY_FILE.fullmatch(path.name) or TOMBSTONE.fullmatch(path.name):
            if path.is_symlink() or not path.is_file():
                raise BackupError("恢复控制目录内发现非普通文件")
            files[path.name] = path
    for name in entries:
        if name.startswith("tombstones/"):
            marker = Path(name).name
            current = files.get(marker)
            if current is None or current.read_bytes() != (source / name).read_bytes():
                raise BackupError("最新控制目录缺少备份点已有的录音墓碑或内容冲突")
    return files, live_generation


def tombstone_rows(files):
    rows = []
    for name, path in files.items():
        if not TOMBSTONE.fullmatch(name):
            continue
        family, child, deleted = path.read_text(encoding="ascii").splitlines()
        timestamp = datetime.fromisoformat(deleted.replace("Z", "+00:00"))
        ids = (int(family), int(child))
        if timestamp.utcoffset() is None or any(not 0 < number <= 9_223_372_036_854_775_807 for number in ids):
            raise BackupError("恢复控制目录内含无效录音墓碑")
        rows.append(f"('{UUID(path.stem)}'::uuid, {ids[0]}::bigint, {ids[1]}::bigint, "
                    f"'{timestamp.isoformat()}'::timestamptz)")
    return rows


def rotate(db, epoch, generation, media_ids, tombstones):
    # 唯一进入 SQL 的外部值已验证为 UUID 或整数。
    valid_audio = ", ".join(f"'{UUID(item)}'" for item in media_ids)
    missing = f"AND recording_id NOT IN ({valid_audio})" if valid_audio else ""
    deletions = ""
    if tombstones:
        values = ", ".join(tombstones)
        deletions = f"""
            WITH markers (id, family, child, deleted) AS (VALUES {values}),
            applied AS (
                INSERT INTO speech_record (recording_id, child_id, state, deleted_at)
                SELECT markers.id, markers.child, 'DELETED', markers.deleted FROM markers
                JOIN child_profile c ON c.id = child AND c.family_id = family
                ON CONFLICT (recording_id) DO UPDATE SET state = 'DELETED', deleted_at = excluded.deleted_at,
                    source_event_id = NULL, storage_key = NULL, sha256 = NULL, mime_type = NULL,
                    duration_ms = NULL, size_bytes = NULL
                WHERE speech_record.child_id = excluded.child_id AND speech_record.state <> 'DELETED'
                RETURNING child_id, recording_id
            )
            INSERT INTO sync_change_log (child_id, resource, value, operation)
            SELECT child_id, 'speech_record:' || recording_id,
                   jsonb_build_object('recordingId', recording_id), 'DELETE' FROM applied;
        """
    return int(sql(db, f"""
        BEGIN;
        UPDATE family_account
        SET stream_epoch = '{epoch}', auth_generation = greatest(auth_generation, {generation}) + 1;
        UPDATE client_device SET revoked = true, revoked_at = now() WHERE NOT revoked;
        UPDATE parent_session SET revoked_at = now() WHERE revoked_at IS NULL;
        UPDATE pair_code SET consumed_at = now() WHERE consumed_at IS NULL;
        DELETE FROM pin_attempt;
        DO $$ BEGIN
           IF to_regclass('public.parent_recovery_code') IS NOT NULL THEN DELETE FROM parent_recovery_code; END IF;
        END $$;
        {deletions}
        UPDATE speech_record SET state = 'MISSING' WHERE state = 'READY' {missing};
        WITH positions AS (
            SELECT c.id, f.stream_epoch, nextval(pg_get_serial_sequence('sync_change_log', 'seq')) AS seq
            FROM child_profile c JOIN family_account f ON f.id = c.family_id
        )
        INSERT INTO sync_change_log (seq, child_id, resource, value) OVERRIDING SYSTEM VALUE
        SELECT p.seq, p.id, 'reward_summary:' || p.id,
            jsonb_build_object('streamEpoch', p.stream_epoch, 'settlementCursor', p.seq,
                'confirmedStars', coalesce(sum(s.delta), 0),
                'grants', coalesce(jsonb_agg(jsonb_build_object('grantKey', s.grant_key, 'delta', s.delta)
                    ORDER BY s.grant_key) FILTER (
                        WHERE s.learning_day >= (now() AT TIME ZONE 'Asia/Shanghai')::date - 30
                    ), '[]'::jsonb))
        FROM positions p LEFT JOIN star_ledger s ON s.child_id = p.id
        GROUP BY p.seq, p.id, p.stream_epoch;
        SELECT auth_generation FROM family_account;
        COMMIT;
    """))


def restore(args, compose, db):
    source = args.backup.resolve(strict=True)
    control = args.control_dir.resolve(strict=True)
    if overlaps(source, control):
        raise BackupError("备份和恢复控制副本必须独立")
    manifest, entries = verify_backup(source)
    server = container_id(compose, "server")
    project = inspect(server, '{{index .Config.Labels "com.docker.compose.project"}}')
    if project == manifest["project"] or inspect(server, "{{.State.Status}}") != "created":
        raise BackupError("必须使用项目名不同且应用容器从未启动的新 Compose 项目")
    mounts = mounted_paths(server)
    media = mounts.get(MEDIA_ROOT)
    if media is None or not media.is_dir() or any(media.iterdir()) or overlaps(media, REPOSITORY):
        raise BackupError("目标媒体目录必须位于仓库外并为空")
    if any(overlaps(path, media) for path in (source, control)):
        raise BackupError("目标媒体目录必须与备份和独立控制目录分离")
    lock = Path("/tmp") / f"guoyu-backup-{server}.lock"
    with exclusive_lock(lock), exclusive_lock(control / ".control.lock"):
        files, generation = select_control(control, source, entries, manifest.get("controlFingerprint"))
        tombstones = tombstone_rows(files)
        require_empty_volume(server, CONTROL_ROOT)
        require_empty_volume(server, RECORDING_ROOT)
        if sql(db, "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';") != "0":
            raise BackupError("目标数据库必须为空")
        with (source / "database.dump").open("rb") as stream:
            database(db, ["pg_restore", "--no-owner", "--no-acl", "--single-transaction"],
                     "PostgreSQL 归档恢复失败", stdin=stream, stdout=subprocess.DEVNULL)
        if sql(db, "SELECT count(*) FROM family_account;") != "1":
            raise BackupError("备份中需要一个已初始化的家庭")
        audio = {}
        for name, entry in entries.items():
            if name.startswith("media/"):
                with (source / name).open("rb") as stream:
                    checked_copy(stream, media / name[6:], (entry["sizeBytes"], entry["sha256"]))
            if name.startswith("recordings/") and Path(name).stem + ".deleted" not in files:
                audio[name.removeprefix("recordings/")] = source / name
        epoch = uuid4()
        install_archive(server, RECORDING_ROOT, audio, audio=True)
        new_generation = rotate(db, epoch, generation, [Path(name).stem for name in audio], tombstones)
        files["restored-epoch"] = (str(epoch) + "\n").encode("ascii")
        install_archive(server, CONTROL_ROOT, files)
        with tempfile.NamedTemporaryFile(dir=control, prefix=".generation-", delete=False) as partial:
            temporary = Path(partial.name)
            try:
                partial.write(f"{new_generation}\n".encode("ascii"))
                partial.flush()
                os.fsync(partial.fileno())
                temporary.replace(control / "auth-generation")
            finally:
                temporary.unlink(missing_ok=True)
        sync_directory(control)
        print(f"恢复完成，备份时点 {manifest['createdAtUtc']}，新代次 {epoch}。目标应用仍在停止状态。")


def issue_code(db):
    if not sys.stdout.isatty():
        raise BackupError("请从 NAS 本地交互终端生成恢复码，终端不应被录制")
    code = secrets.token_hex(16)
    hashed = hashlib.sha256(code.encode("ascii")).hexdigest()
    created = sql(db, f"""
        INSERT INTO parent_recovery_code (family_id, code_hash, expires_at)
        SELECT id, '{hashed}', now() + interval '10 minutes' FROM family_account
        ON CONFLICT (family_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at
        RETURNING family_id;
    """)
    if not created:
        raise BackupError("未找到已初始化的家庭")
    print("家长恢复码（10 分钟内可用一次）")
    print(code)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--compose-file", type=Path, default=REPOSITORY / "deploy/docker-compose.yml")
    parser.add_argument("--env-file", type=Path)
    parser.add_argument("--project-name")
    commands = parser.add_subparsers(dest="command", required=True)
    recover = commands.add_parser("restore")
    recover.add_argument("--backup", type=Path, required=True)
    recover.add_argument("--control-dir", type=Path, required=True)
    commands.add_parser("issue-code")
    args = parser.parse_args()
    compose = ["docker", "compose", "-f", str(args.compose_file.resolve(strict=True))]
    if args.env_file:
        compose += ["--env-file", str(args.env_file.resolve(strict=True))]
    if args.project_name:
        compose += ["--project-name", args.project_name]
    os.umask(0o077)
    try:
        db = container_id(compose, "db")
        if args.command == "restore":
            restore(args, compose, db)
        else:
            issue_code(db)
    except (BackupError, OSError, KeyError, ValueError, TypeError) as error:
        print(f"恢复操作失败：{error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
