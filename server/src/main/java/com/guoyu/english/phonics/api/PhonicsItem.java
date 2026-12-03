package com.guoyu.english.phonics.api;

import java.util.List;

import com.guoyu.english.phonics.domain.PhonemePosition;

/** 单道听音选词题。答案随内容版本下发，供端侧离线反馈。 */
public record PhonicsItem(String itemId, String letter, String phoneme, PhonemePosition position, String audio,
                          String correctOptionId, List<PhonicsOption> options) {
}
