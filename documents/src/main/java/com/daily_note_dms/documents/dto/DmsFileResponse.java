package com.daily_note_dms.documents.dto;

public record DmsFileResponse(
        String downloadUrl, String fileName, String key
) {
}
