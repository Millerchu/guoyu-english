package com.guoyu.english.content.infrastructure;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ContentPackMapper {

    @Select("""
            SELECT pack_id, pack_version, lesson_id, lesson_version, min_app_version
            FROM content_pack
            WHERE pack_id > #{afterId}
               OR (pack_id = #{afterId} AND pack_version < #{beforeVersion})
            ORDER BY pack_id, pack_version DESC
            LIMIT #{limit}
            """)
    List<ContentPackRow> page(@Param("afterId") String afterId, @Param("beforeVersion") int beforeVersion,
            @Param("limit") int limit);

    @Select("""
            SELECT pack_id, pack_version, lesson_id, lesson_version, min_app_version
            FROM content_pack
            WHERE pack_id = #{packId} AND pack_version = #{version}
            """)
    ContentPackRow find(@Param("packId") String packId, @Param("version") int version);

    @Select("""
            SELECT storage_key, size_bytes, sha256, mime
            FROM content_pack_asset
            WHERE pack_id = #{packId} AND pack_version = #{version}
            ORDER BY storage_key
            """)
    List<ContentPackAssetRow> listAssets(@Param("packId") String packId, @Param("version") int version);
}
