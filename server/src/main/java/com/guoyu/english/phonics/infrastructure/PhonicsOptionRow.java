package com.guoyu.english.phonics.infrastructure;

/** 练习题关联的单个词条选项。 */
public record PhonicsOptionRow(String itemId, String optionId, String word, String image, String audio) {
}
