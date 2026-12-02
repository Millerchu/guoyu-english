package com.guoyu.english.content.api;

import java.util.List;

/** 指定版本的完整文件清单。 */
public record ContentPackManifest(
        String packId, int version, String lessonId, int lessonVersion, String minAppVersion,
        List<ContentPackAsset> assets) {
}
