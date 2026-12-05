package com.daily_notes.notes.collaboration.dto;

public class NoteChatMessageDto {

    private String eventId;
    private String messageId;
    private String correlationId;
    private String noteId;
    private String senderId;
    private String message;
    private AttachmentMetadataDto attachment;
    private Long timestamp;

    public NoteChatMessageDto() {
    }

    public NoteChatMessageDto(
            String eventId,
            String messageId,
            String noteId,
            String senderId,
            String message,
            AttachmentMetadataDto attachment,
            Long timestamp) {

        this.eventId = eventId;
        this.messageId = messageId;
        this.noteId = noteId;
        this.senderId = senderId;
        this.message = message;
        this.attachment = attachment;
        this.timestamp = timestamp;
    }

    public String getEventId() {
        return eventId;
    }

    public void setEventId(String eventId) {
        this.eventId = eventId;
    }

    public String getMessageId() {
        return messageId;
    }

    public void setMessageId(String messageId) {
        this.messageId = messageId;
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

    public AttachmentMetadataDto getAttachment() {
        return attachment;
    }

    public void setAttachment(AttachmentMetadataDto attachment) {
        this.attachment = attachment;
    }

    public Long getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Long timestamp) {
        this.timestamp = timestamp;
    }
}