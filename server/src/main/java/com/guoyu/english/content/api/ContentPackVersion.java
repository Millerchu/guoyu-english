package com.guoyu.english.content.api;

/** 目录中的资源包版本及其适用课程。 */
public record ContentPackVersion(String packId, int version, String lessonId, int lessonVersion, String minAppVersion) {
}
