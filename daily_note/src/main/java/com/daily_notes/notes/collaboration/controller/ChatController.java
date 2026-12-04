/*
package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.ChatAttachmentDto;

import com.daily_notes.notes.collaboration.service.ChatS3Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/chat")
public class ChatController {

    private static final Logger log =
            LoggerFactory.getLogger(ChatController.class);

    private final ChatS3Service chatS3Service;

    public ChatController(ChatS3Service chatS3Service) {
        this.chatS3Service = chatS3Service;
    }

    @GetMapping("/attachment/{referenceId}")
    public ResponseEntity<ChatAttachmentDto> getAttachment(
            @PathVariable String referenceId) {

        log.info("Received attachment fetch request. referenceId={}",
                referenceId);*/
/**//*


        try {
            ChatAttachmentDto attachment =
                    chatS3Service.getAttachment(referenceId);

            log.info("Attachment fetched successfully. referenceId={}",
                    referenceId);*/
/**//*


            return ResponseEntity.ok(attachment);

        } catch (Exception ex) {

            log.error("Failed to fetch attachment. referenceId={}",
                    referenceId, ex);

            throw ex;
        }
    }
}
*/
