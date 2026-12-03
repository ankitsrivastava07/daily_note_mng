package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.service.NoteChatEventProducer;
import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/collaboration")
public class NoteCollaborationController {

    private static final Logger log = LoggerFactory.getLogger(NoteCollaborationController.class);

    private final NoteCollaborationService collaborationService;
    private final NoteChatEventProducer eventProducer;

    public NoteCollaborationController(
            NoteCollaborationService collaborationService,
            NoteChatEventProducer eventProducer) {
        this.collaborationService = collaborationService;
        this.eventProducer = eventProducer;
    }

    @GetMapping("/notes/{noteId}/messages")
    public ResponseEntity<List<NoteChatMessageDto>> getChatHistory(@PathVariable String noteId) {
        return ResponseEntity.ok(collaborationService.getHistory(noteId));
    }

    @PostMapping(value = "/ws/connect", consumes = "*/*")
    public ResponseEntity<String> onConnect(@RequestBody String rawPayload) throws Exception {
        JsonNode payload = new ObjectMapper().readTree(rawPayload);
        String connectionId = payload.path("connectionId").asText();
        String noteId = payload.path("noteId").asText("global");
        if (noteId.isBlank()) noteId = "global";

        collaborationService.registerConnection(noteId, connectionId);
        log.info("WS Connected | noteId={} connectionId={}", noteId, connectionId);
        return ResponseEntity.ok("CONNECTED");
    }


    @PostMapping(value = "/ws/disconnect", consumes = "*/*")
    public ResponseEntity<String> onDisconnect(
            @RequestBody(required = false) String rawPayload) {

        log.info("WS disconnect request received. payloadPresent={}",
                rawPayload != null && !rawPayload.isBlank());

        try {
            if (rawPayload == null || rawPayload.isBlank()) {
                log.warn("WS disconnect received with empty payload");
                return ResponseEntity.ok("DISCONNECTED");
            }

            JsonNode payload = new ObjectMapper().readTree(rawPayload);

            String connectionId = payload.path("connectionId").asText();
            String noteId = payload.path("noteId").asText("global");

            if (connectionId.isBlank()) {
                log.warn("WS disconnect skipped: connectionId is missing");
                return ResponseEntity.ok("DISCONNECTED");
            }

            if (noteId.isBlank()) {
                noteId = "global";
            }

            log.info("Removing WS connection. noteId={}, connectionId={}",
                    noteId, connectionId);

            collaborationService.removeConnection(noteId, connectionId);

            log.info("WS disconnected successfully. noteId={}, connectionId={}",
                    noteId, connectionId);

            return ResponseEntity.ok("DISCONNECTED");

        } catch (Exception ex) {
            log.error("WS disconnect processing failed", ex);
            throw new RuntimeException("Failed to process WS disconnect", ex);
        }
    }

    @PostMapping(value = "/ws/send", consumes = "*/*")
    public ResponseEntity<String> onSendMessage(@RequestBody String rawPayload) throws Exception {
        JsonNode payload = new ObjectMapper().readTree(rawPayload);
        JsonNode body = payload.path("body");
        String noteId = body.path("noteId").asText(payload.path("noteId").asText("global"));

        AttachmentMetadataDto attachment = null;
        if (body.has("attachment") && !body.get("attachment").isNull()) {
            JsonNode att = body.get("attachment");
            attachment = new AttachmentMetadataDto(
                    att.path("fileName").asText(),
                    att.path("objectKey").asText(),
                    att.path("contentType").asText(),
                    att.has("fileSizeBytes") ? att.get("fileSizeBytes").asLong() : null,
                    null
            );
        }

        NoteChatMessageDto eventDto = new NoteChatMessageDto(
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                noteId,
                body.path("senderId").asText("ankit0397"),
                body.path("message").asText(""),
                attachment,
                String.valueOf(Instant.now().toEpochMilli())
        );

        eventProducer.publishChatEvent(eventDto);
        return ResponseEntity.ok("SENT");
    }

    @PostMapping("/events/kafka")
    public ResponseEntity<String> onKafkaEvent(@RequestBody JsonNode kafkaEvent) {
        JsonNode records = kafkaEvent.path("records");
        records.fields().forEachRemaining(entry -> {
            for (JsonNode record : entry.getValue()) {
                String decodedJson = new String(
                        Base64.getDecoder().decode(record.path("value").asText()),
                        StandardCharsets.UTF_8
                );
                collaborationService.processAndBroadcast(decodedJson);
            }
        });
        return ResponseEntity.ok("PROCESSED");
    }
}
