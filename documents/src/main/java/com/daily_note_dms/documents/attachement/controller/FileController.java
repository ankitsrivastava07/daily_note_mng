package com.daily_note_dms.documents.attachement.controller;

import com.daily_note_dms.documents.attachement.dto.FileDeleteRequest;
import com.daily_note_dms.documents.attachement.service.FileService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/{referenceId}/file/dms")
public class FileController {

    private final FileService fileService;

    public FileController(FileService fileService) {
        this.fileService = fileService;
    }

    @GetMapping
    public ResponseEntity<?> getAllDocumentsByNoteId(@PathVariable String referenceId,
                                                     @RequestHeader String userId) {
        return new ResponseEntity<>(fileService.getAllDocumentByReferenceId(referenceId, userId),
                HttpStatus.OK);
    }

    @GetMapping("/presigned")
    public ResponseEntity<?> createPresignedURL(@PathVariable String referenceId,
                                                @RequestParam List<String> fileName,
                                                @RequestParam String contentType,
                                                @RequestHeader String userId) {
        return new ResponseEntity<>(fileService
                .getPresignedURL(referenceId, contentType, fileName, userId),
                HttpStatus.CREATED);
    }

    @DeleteMapping
    public ResponseEntity<?> handleDeleteAttachmentById(@PathVariable String referenceId,
                                                        @RequestBody FileDeleteRequest deleteRequest) {
        fileService.handleDeleteAttachmentById(referenceId, deleteRequest);
        return new ResponseEntity<>(HttpStatus.NO_CONTENT);
    }
}
