package com.guoyu.english.content.api;

/** 以媒体目录为根的相对路径、字节数、SHA-256 和 MIME。 */
public record ContentPackAsset(String path, long size, String sha256, String mime) {
}
