package com.daily_notes.notes.dto;

import java.io.Serializable;

public record
CreateShortNoteDto(String categoryId, String categoryType, String title, String content,
                   String userId, Integer attachement) implements Serializable {

    public CreateShortNoteDto(String categoryId, String userId) {
        this(categoryId,
                "", "", "", userId, 0);
    }
}

