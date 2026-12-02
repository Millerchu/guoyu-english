package com.guoyu.english.content.api;

import java.util.List;

/** 可领取的资源包版本以及下一页游标。 */
public record ContentPackPage(List<ContentPackVersion> packs, String nextCursor) {
}
