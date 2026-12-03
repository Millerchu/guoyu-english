package com.guoyu.english.phonics.infrastructure;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import com.guoyu.english.content.infrastructure.ContentPackAssetRow;

@Mapper
public interface PhonicsMapper {

    @Select("""
            SELECT max(pack_version) FROM phonics_pack WHERE pack_id = #{packId}
            """)
    Integer findLatestVersion(@Param("packId") String packId);

    @Select("""
            SELECT i.item_id, i.letter, i.phoneme, i.phoneme_position AS "position",
                   a.storage_key AS audio, i.correct_option_id
            FROM phonics_item i
            JOIN media_asset a ON a.asset_id = i.audio_asset_id
            WHERE i.pack_id = #{packId} AND i.pack_version = #{version}
            ORDER BY i.sort_order
            """)
    List<PhonicsItemRow> listItems(@Param("packId") String packId, @Param("version") int version);

    @Select("""
            SELECT o.item_id, o.lexeme_id AS option_id, l.english AS word,
                   image.storage_key AS image, audio.storage_key AS audio
            FROM phonics_option o
            JOIN lexeme l ON l.lexeme_id = o.lexeme_id
            JOIN lesson_lexeme ll ON (ll.lesson_id, ll.lesson_version, ll.lexeme_id)
                = (o.lesson_id, o.lesson_version, o.lexeme_id)
            JOIN media_asset image ON image.asset_id = ll.image_asset_id
            JOIN media_asset audio ON audio.asset_id = ll.audio_asset_id
            WHERE o.pack_id = #{packId} AND o.pack_version = #{version}
            ORDER BY o.item_id, o.sort_order
            """)
    List<PhonicsOptionRow> listOptions(@Param("packId") String packId, @Param("version") int version);

    @Select("""
            SELECT media.storage_key, media.size_bytes, media.sha256, media.mime
            FROM media_asset media
            JOIN (
                SELECT audio_asset_id AS asset_id FROM phonics_item
                WHERE pack_id = #{packId} AND pack_version = #{version}
                UNION
                SELECT asset_id
                FROM phonics_option o
                JOIN lesson_lexeme ll ON (ll.lesson_id, ll.lesson_version, ll.lexeme_id)
                    = (o.lesson_id, o.lesson_version, o.lexeme_id)
                CROSS JOIN LATERAL (VALUES (ll.image_asset_id), (ll.audio_asset_id)) AS assets(asset_id)
                WHERE o.pack_id = #{packId} AND o.pack_version = #{version}
            ) required ON required.asset_id = media.asset_id
            ORDER BY media.storage_key
            """)
    List<ContentPackAssetRow> listAssets(@Param("packId") String packId, @Param("version") int version);
}
