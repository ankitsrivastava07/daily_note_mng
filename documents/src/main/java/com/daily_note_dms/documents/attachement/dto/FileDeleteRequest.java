package com.daily_note_dms.documents.attachement.dto;

public class FileDeleteRequest {
    private String fileName;
    private String objectKey;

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
}
