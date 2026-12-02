CREATE TABLE content_pack (
    pack_id varchar(64) NOT NULL,
    pack_version integer NOT NULL,
    lesson_id varchar(64) NOT NULL,
    lesson_version integer NOT NULL,
    min_app_version varchar(32) NOT NULL,
    PRIMARY KEY (pack_id, pack_version),
    FOREIGN KEY (lesson_id, lesson_version) REFERENCES lesson (lesson_id, version),
    CONSTRAINT content_pack_id_shape CHECK (pack_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT content_pack_version_positive CHECK (pack_version > 0),
    CONSTRAINT content_pack_min_app_version_shape CHECK (min_app_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$')
);

CREATE TABLE content_pack_asset (
    pack_id varchar(64) NOT NULL,
    pack_version integer NOT NULL,
    asset_id varchar(80) NOT NULL REFERENCES media_asset (asset_id),
    storage_key varchar(255) NOT NULL,
    size_bytes bigint NOT NULL,
    sha256 char(64) NOT NULL,
    mime varchar(64) NOT NULL,
    PRIMARY KEY (pack_id, pack_version, asset_id),
    UNIQUE (pack_id, pack_version, storage_key),
    FOREIGN KEY (pack_id, pack_version) REFERENCES content_pack (pack_id, pack_version),
    CONSTRAINT content_pack_asset_key_relative CHECK (
        storage_key ~ '^[a-z0-9][a-z0-9._-]*(/[a-z0-9][a-z0-9._-]*)*$'
        AND position('..' in storage_key) = 0
    ),
    CONSTRAINT content_pack_asset_size_positive CHECK (size_bytes > 0),
    CONSTRAINT content_pack_asset_sha256_hex CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT content_pack_asset_mime_supported CHECK (
        mime IN ('image/svg+xml', 'image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/ogg')
    )
);

INSERT INTO content_pack (pack_id, pack_version, lesson_id, lesson_version, min_app_version)
VALUES ('animals-l0', 1, 'animals-001', 1, '0.0.0');

-- 将发布版本和已由素材工具生成的文件元数据一起冻结。
INSERT INTO content_pack_asset (pack_id, pack_version, asset_id, storage_key, size_bytes, sha256, mime)
SELECT pack.pack_id, pack.pack_version, asset.asset_id, asset.storage_key, asset.size_bytes, asset.sha256, asset.mime
FROM content_pack pack
CROSS JOIN LATERAL (
    SELECT image_asset_id AS asset_id FROM lesson_lexeme
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
    UNION
    SELECT audio_asset_id FROM lesson_lexeme
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
    UNION
    SELECT audio_asset_id FROM lesson_sentence
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
) linked
JOIN media_asset asset ON asset.asset_id = linked.asset_id;
