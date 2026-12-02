package com.guoyu.english.calendar.infrastructure;

/**
 * 日历查询校验通过后的儿童基础信息。
 */
public class CalendarChildRow {

    private Long id;

    private String timezoneId;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTimezoneId() {
        return timezoneId;
    }

    public void setTimezoneId(String timezoneId) {
        this.timezoneId = timezoneId;
    }
}
