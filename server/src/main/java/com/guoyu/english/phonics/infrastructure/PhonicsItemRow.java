package com.guoyu.english.phonics.infrastructure;

import com.guoyu.english.phonics.domain.PhonemePosition;

/** 一道题与其标准答案。 */
public record PhonicsItemRow(String itemId, String letter, String phoneme, PhonemePosition position, String audio,
                             String correctOptionId) {
}
