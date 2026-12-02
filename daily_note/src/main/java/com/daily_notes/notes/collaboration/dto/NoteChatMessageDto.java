package com.daily_notes.notes.collaboration.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record NoteChatMessageDto(
        String eventId,
        String correlationId,
        String noteId,
        String senderId,
        String message,
        AttachmentMetadataDto attachment,
        String createdAtEpochMs
) {
    public NoteChatMessageDto withAttachment(AttachmentMetadataDto updatedAttachment) {
        return new NoteChatMessageDto(
                eventId, correlationId, noteId, senderId, message, updatedAttachment, createdAtEpochMs
        );
    }
}
