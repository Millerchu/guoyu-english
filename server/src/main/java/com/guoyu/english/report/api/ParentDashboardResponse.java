package com.guoyu.english.report.api;

import java.util.List;

import com.guoyu.english.auth.api.DeviceSummaryResponse;

/**
 * 家长今日概览响应。仅包含今日学习状态、已确认星星、S13 跳过录音与设备摘要，不含周月报。
 */
public class ParentDashboardResponse {

    private long familyId;

    private Long selectedChildId;

    private String currentDeviceId;

    private String streamEpoch;

    private List<ParentDashboardChildResponse> children;

    private List<DeviceSummaryResponse> devices;

    public long getFamilyId() {
        return familyId;
    }

    public void setFamilyId(long familyId) {
        this.familyId = familyId;
    }

    public Long getSelectedChildId() {
        return selectedChildId;
    }

    public void setSelectedChildId(Long selectedChildId) {
        this.selectedChildId = selectedChildId;
    }

    public String getCurrentDeviceId() {
        return currentDeviceId;
    }

    public void setCurrentDeviceId(String currentDeviceId) {
        this.currentDeviceId = currentDeviceId;
    }

    public String getStreamEpoch() {
        return streamEpoch;
    }

    public void setStreamEpoch(String streamEpoch) {
        this.streamEpoch = streamEpoch;
    }

    public List<ParentDashboardChildResponse> getChildren() {
        return children;
    }

    public void setChildren(List<ParentDashboardChildResponse> children) {
        this.children = children;
    }

    public List<DeviceSummaryResponse> getDevices() {
        return devices;
    }

    public void setDevices(List<DeviceSummaryResponse> devices) {
        this.devices = devices;
    }
}
