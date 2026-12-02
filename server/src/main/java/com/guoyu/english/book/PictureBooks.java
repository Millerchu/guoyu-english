package com.guoyu.english.book;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guoyu.english.sync.SyncMapper;

@Service
public class PictureBooks {

    private final JdbcTemplate db;
    private final SyncMapper changes;
    private final ObjectMapper json;

    public PictureBooks(JdbcTemplate db, SyncMapper changes, ObjectMapper json) {
        this.db = db;
        this.changes = changes;
        this.json = json;
    }

    public BookView current() {
        List<BookView> books = db.query("""
                SELECT book_id, version, title, title_zh FROM picture_book
                WHERE book_id = 'little-cat-finds-home' ORDER BY version DESC LIMIT 1
                """, (row, index) -> new BookView(row.getString(1), row.getInt(2), row.getString(3), row.getString(4),
                        List.of(), List.of()));
        BookView book = books.get(0);
        List<BookItem> items = db.query("""
                SELECT item.page_id, item.item_id, item.page_number, audio.source_text, image.storage_key,
                       audio.storage_key, item.duration_ms
                FROM book_required_item item
                JOIN media_asset image ON image.asset_id = item.image_id
                JOIN media_asset audio ON audio.asset_id = item.audio_id
                WHERE item.book_id = ? AND item.version = ?
                ORDER BY item.page_number, item.item_id
                """, (row, index) -> new BookItem(row.getString(1), row.getString(2), row.getInt(3),
                        row.getString(4), row.getString(5), row.getString(6), row.getInt(7)),
                book.bookId(), book.version());
        List<BookAsset> assets = db.query("""
                SELECT DISTINCT media.storage_key, media.size_bytes, media.sha256, media.mime
                FROM book_required_item item
                JOIN media_asset media ON media.asset_id IN (item.image_id, item.audio_id)
                WHERE item.book_id = ? AND item.version = ?
                ORDER BY media.storage_key
                """, (row, index) -> new BookAsset(row.getString(1), row.getLong(2), row.getString(3), row.getString(4)),
                book.bookId(), book.version());
        return new BookView(book.bookId(), book.version(), book.title(), book.titleZh(), items, assets);
    }

    public boolean validItem(BookRead item, Instant endedAt) {
        List<Integer> durations = db.queryForList("""
                SELECT duration_ms FROM book_required_item
                WHERE book_id = ? AND version = ? AND page_id = ? AND item_id = ?
                """, Integer.class, item.bookId(), item.bookVersion(), item.pageId(), item.itemId());
        return !durations.isEmpty()
                && Duration.between(item.startedAt(), endedAt).compareTo(
                        Duration.ofMillis(Math.max(1, durations.get(0) - 350))) >= 0;
    }

    /** 在原学习事件的事务和家庭流锁内更新绘本投影。 */
    public void read(UUID id, long child, BookRead item, Instant occurredAt) {
        db.update("""
                INSERT INTO book_read_event (event_id, child_id, book_id, version, item_id, reading_cycle_id,
                                             occurred_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, id, child, item.bookId(), item.bookVersion(), item.itemId(), item.readingCycleId(),
                java.sql.Timestamp.from(occurredAt));
        List<String> items = db.queryForList("""
                SELECT DISTINCT item_id FROM book_read_event WHERE child_id = ? AND book_id = ? AND version = ?
                ORDER BY item_id
                """, String.class, child, item.bookId(), item.bookVersion());
        var projection = json.createObjectNode().put("bookId", item.bookId()).put("bookVersion", item.bookVersion())
                .put("completed", count("book_first_completion", child, item.bookId()) > 0)
                .put("rereadCount", count("book_reread_completion", child, item.bookId()));
        projection.set("itemIds", json.valueToTree(items));
        changes.change(child, "book_progress:" + item.bookId() + ":" + item.bookVersion(), projection.toString());
    }

    private int count(String view, long child, String book) {
        return db.queryForObject("SELECT count(*) FROM " + view + " WHERE child_id = ? AND book_id = ?",
                Integer.class, child, book);
    }
}
