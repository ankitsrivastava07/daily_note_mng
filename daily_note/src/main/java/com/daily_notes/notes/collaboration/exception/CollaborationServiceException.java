package com.daily_notes.notes.collaboration.exception;

public class CollaborationServiceException extends RuntimeException {
    private final String errorCode;

    public CollaborationServiceException(String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
