package com.daily_note_dms.documents.globalExceptionHandler.exception;

public class DmsEntityNotFoundException extends RuntimeException {
    public DmsEntityNotFoundException(String message) {
        super(message);
    }
}
