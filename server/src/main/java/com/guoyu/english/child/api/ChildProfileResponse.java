package com.guoyu.english.child.api;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

import com.guoyu.english.learning.api.DailyAssignmentResponse;

/** 儿童档案及其任务发行终点。建档时返回初始任务。 */
@JsonPropertyOrder({
        "childId",
        "nickname",
        "ageBand",
        "dailyMinutes",
        "timezoneId",
        "timezoneVersion",
        "profileVersion",
        "pendingTimezone",
        "pendingTimezoneEffectiveAt",
        "issuedThrough",
        "assignments"
})
public class ChildProfileResponse {

    private Long childId;

    private String nickname;

    private String ageBand;

    private Integer dailyMinutes;

    private String timezoneId;

    private Integer timezoneVersion;

    private Integer profileVersion;

    private String pendingTimezone;

    private String pendingTimezoneEffectiveAt;

    private String issuedThrough;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private List<DailyAssignmentResponse> assignments;

    public Long getChildId() {
        return childId;
    }

    public void setChildId(Long childId) {
        this.childId = childId;
    }

    public String getNickname() {
        return nickname;
    }

    public void setNickname(String nickname) {
        this.nickname = nickname;
    }

    public String getAgeBand() {
        return ageBand;
    }

    public void setAgeBand(String ageBand) {
        this.ageBand = ageBand;
    }

    public Integer getDailyMinutes() {
        return dailyMinutes;
    }

    public void setDailyMinutes(Integer dailyMinutes) {
        this.dailyMinutes = dailyMinutes;
    }

    public String getTimezoneId() {
        return timezoneId;
    }

    public void setTimezoneId(String timezoneId) {
        this.timezoneId = timezoneId;
    }

    public Integer getTimezoneVersion() {
        return timezoneVersion;
    }

    public void setTimezoneVersion(Integer timezoneVersion) {
        this.timezoneVersion = timezoneVersion;
    }

    public Integer getProfileVersion() {
        return profileVersion;
    }

    public void setProfileVersion(Integer profileVersion) {
        this.profileVersion = profileVersion;
    }

    public String getPendingTimezone() {
        return pendingTimezone;
    }

    public void setPendingTimezone(String pendingTimezone) {
        this.pendingTimezone = pendingTimezone;
    }

    public String getPendingTimezoneEffectiveAt() {
        return pendingTimezoneEffectiveAt;
    }

    public void setPendingTimezoneEffectiveAt(String pendingTimezoneEffectiveAt) {
        this.pendingTimezoneEffectiveAt = pendingTimezoneEffectiveAt;
    }

    public String getIssuedThrough() {
        return issuedThrough;
    }

    public void setIssuedThrough(String issuedThrough) {
        this.issuedThrough = issuedThrough;
    }

    public List<DailyAssignmentResponse> getAssignments() {
        return assignments;
    }

    public void setAssignments(List<DailyAssignmentResponse> assignments) {
        this.assignments = assignments;
    }
}
