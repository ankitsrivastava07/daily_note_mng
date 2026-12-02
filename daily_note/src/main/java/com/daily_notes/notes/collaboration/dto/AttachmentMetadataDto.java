package com.daily_notes.notes.collaboration.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AttachmentMetadataDto(
        String fileName,
        String objectKey,
        String contentType,
        Long fileSizeBytes,
        String downloadUrl
) {
    public AttachmentMetadataDto withDownloadUrl(String signedUrl) {
        return new AttachmentMetadataDto(fileName, objectKey, contentType, fileSizeBytes, signedUrl);
    }
}
