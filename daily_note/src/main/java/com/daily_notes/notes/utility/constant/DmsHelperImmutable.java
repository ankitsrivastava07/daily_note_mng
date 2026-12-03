package com.daily_notes.notes.utility.constant;

import java.util.ArrayList;
import java.util.List;

public class DmsHelperImmutable {
    private String msg;
    private String payload;
    private List<String> path;

    public DmsHelperImmutable(String msg, String payload, List<String> path) {
        this.msg = msg;
        this.payload = payload;
        this.path = new ArrayList<>(path);
    }
}
