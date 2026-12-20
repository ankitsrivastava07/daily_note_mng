package com.dailynote.authentication.common.exception.exception;

import java.io.Serial;

public class EmailAlreadyExistException extends RuntimeException {

    @Serial
    private static final long serialVersionUID = 1L;
    private String message;

    public EmailAlreadyExistException(String message) {
        super(message);

    }
}
