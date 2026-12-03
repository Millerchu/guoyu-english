package com.guoyu.english.phonics.api;

import java.util.List;

import com.guoyu.english.content.api.ContentPackAsset;

/** 已发布的练习版本及离线资源清单。 */
public record PhonicsPractice(String packId, int version, List<PhonicsItem> items, List<ContentPackAsset> assets) {
}
