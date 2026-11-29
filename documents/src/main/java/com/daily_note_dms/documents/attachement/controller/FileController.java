package com.daily_note_dms.documents.attachement.controller;

import com.daily_note_dms.documents.attachement.service.FileService;
import com.daily_note_dms.documents.dto.DocumentDto;
import com.daily_note_dms.documents.service.DocumentService;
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

    @PostMapping
    public ResponseEntity<?> saveFile(@PathVariable String referenceId,
                                      @RequestBody List<DocumentDto> documentDtos) {
        return new ResponseEntity<>(fileService
                .saveFile(referenceId, documentDtos),
                HttpStatus.CREATED);
    }

    @GetMapping
    public ResponseEntity<?> getAllDocumentsByNoteId(@PathVariable String referenceId) {
        return new ResponseEntity<>(fileService.getAllDocumentByNoteId(referenceId),
                HttpStatus.OK);
    }

    @GetMapping("/presigned")
    public ResponseEntity<?> createPresignedURL(@PathVariable String referenceId,
                                                @RequestParam List<String> fileName,
                                                @RequestParam(required = true) String contentType) {
        return new ResponseEntity<>(fileService
                .getPresignedURL(referenceId,contentType, fileName), HttpStatus.CREATED);
    }

}
