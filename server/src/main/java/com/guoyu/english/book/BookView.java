package com.guoyu.english.book;

import java.util.List;

public record BookView(String bookId, int version, String title, String titleZh, List<BookItem> items, List<BookAsset> assets) {
}
