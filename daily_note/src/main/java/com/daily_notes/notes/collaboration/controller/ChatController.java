package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.ChatAttachmentDto;
import com.daily_notes.notes.collaboration.dto.ChatS3Service;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/chat")
public class ChatController {

    private final ChatS3Service chatS3Service;

    public ChatController(ChatS3Service chatS3Service) {
        this.chatS3Service = chatS3Service;
    }

    @GetMapping("/attachment/{referenceId}")
    public ResponseEntity<ChatAttachmentDto> getAttachment(
            @PathVariable String referenceId) {

        return ResponseEntity.ok(
                chatS3Service.getAttachment(referenceId)
        );
    }
}