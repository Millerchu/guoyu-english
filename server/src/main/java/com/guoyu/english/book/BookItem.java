package com.guoyu.english.book;

public record BookItem(String pageId, String itemId, int pageNumber, String text, String image, String audio,
                       int durationMs) {
}
