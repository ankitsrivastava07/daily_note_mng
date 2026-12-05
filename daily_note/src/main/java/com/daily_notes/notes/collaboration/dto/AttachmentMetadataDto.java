package com.daily_notes.notes.collaboration.dto;

public class AttachmentMetadataDto {

    private String fileName;
    private String objectKey;
    private String contentType;
    private Long fileSizeBytes;

    public AttachmentMetadataDto() {
    }

    public AttachmentMetadataDto(
            String fileName,
            String objectKey,
            String contentType,
            Long fileSizeBytes) {

        this.fileName = fileName;
        this.objectKey = objectKey;
        this.contentType = contentType;
        this.fileSizeBytes = fileSizeBytes;
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName;
    }

    public String getObjectKey() {
        return objectKey;
    }

    public void setObjectKey(String objectKey) {
        this.objectKey = objectKey;
    }

    public String getContentType() {
        return contentType;
    }

    public void setContentType(String contentType) {
        this.contentType = contentType;
    }

    public Long getFileSizeBytes() {
        return fileSizeBytes;
    }

    public void setFileSizeBytes(Long fileSizeBytes) {
        this.fileSizeBytes = fileSizeBytes;
    }
}