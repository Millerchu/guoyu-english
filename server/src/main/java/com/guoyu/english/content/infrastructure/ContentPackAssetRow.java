package com.guoyu.english.content.infrastructure;

/** 资源包中冻结的文件元数据。 */
public record ContentPackAssetRow(String storageKey, long sizeBytes, String sha256, String mime) {
}
