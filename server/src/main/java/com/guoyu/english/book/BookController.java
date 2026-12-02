package com.guoyu.english.book;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;

@RestController
public class BookController {

    private final DeviceAuthenticator devices;
    private final PictureBooks books;

    public BookController(DeviceAuthenticator devices, PictureBooks books) {
        this.devices = devices;
        this.books = books;
    }

    @GetMapping("/api/v1/books/current")
    public ApiResponse<BookView> current(@RequestHeader(value = "Authorization", required = false) String token) {
        devices.requireActive(token);
        return ApiResponses.ok(books.current());
    }
}
