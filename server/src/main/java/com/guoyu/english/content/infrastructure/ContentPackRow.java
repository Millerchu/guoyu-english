package com.guoyu.english.content.infrastructure;

/** 资源包版本的数据库读取结果。 */
public record ContentPackRow(String packId, int packVersion, String lessonId, int lessonVersion, String minAppVersion) {
}
