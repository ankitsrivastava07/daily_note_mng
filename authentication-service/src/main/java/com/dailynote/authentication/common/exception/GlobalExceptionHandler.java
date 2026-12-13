package com.dailynote.authentication.common.exception;

import com.dailynote.authentication.users.dto.ApiResponse;
import com.mongodb.MongoException;
import com.mongodb.MongoSocketException;
import com.mongodb.MongoTimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger LOGGER = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler({
            MongoTimeoutException.class,
            MongoSocketException.class,
            MongoException.class
    })
    public ResponseEntity<ApiResponse> handleMongoException(Exception ex) {
        LOGGER.info("MongoDB connectivity issue: {}", ex.getMessage());

        ApiResponse response = new ApiResponse();
        response.setSuccess(false);
        response.setMessage("Database temporarily unavailable. Please try again later.");
        return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(response);
    }
}
