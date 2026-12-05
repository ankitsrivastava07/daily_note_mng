package com.daily_notes.notes.collaboration.dto;

public class NoteChatMessageDto {

    private String eventId;
    private String correlationId;
    public String noteId;
    public String senderId;
    private String message;
    private Long timestamp;

    public NoteChatMessageDto() {
    }

    public NoteChatMessageDto(
            String eventId,
            String correlationId,
            String noteId,
            String senderId,
            String message,
            Long timestamp
    ) {
        this.eventId = eventId;
        this.correlationId = correlationId;
        this.noteId = noteId;
        this.senderId = senderId;
        this.message = message;
        this.timestamp = timestamp;
    }

    public String getEventId() {
        return eventId;
    }

    public void setEventId(String eventId) {
        this.eventId = eventId;
    }

    public String getCorrelationId() {
        return correlationId;
    }

    public void setCorrelationId(String correlationId) {
        this.correlationId = correlationId;
    }

    public String getNoteId() {
        return noteId;
    }

    public void setNoteId(String noteId) {
        this.noteId = noteId;
    }

    public String getSenderId() {
        return senderId;
    }

    public void setSenderId(String senderId) {
        this.senderId = senderId;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public Long getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Long timestamp) {
        this.timestamp = timestamp;
    }
}