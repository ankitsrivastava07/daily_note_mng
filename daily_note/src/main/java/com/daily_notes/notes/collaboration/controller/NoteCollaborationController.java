package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.kafka.producer.NoteChatEventProducer;
import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/collaboration/ws")
public class NoteCollaborationController {

    private static final Logger log = LoggerFactory.getLogger(NoteCollaborationController.class);

    private final NoteCollaborationService collaborationService;
    private final NoteChatEventProducer chatEventProducer;
    private final ObjectMapper objectMapper;

    public NoteCollaborationController(
            NoteCollaborationService collaborationService,
            NoteChatEventProducer chatEventProducer,
            ObjectMapper objectMapper
    ) {
        this.collaborationService = collaborationService;
        this.chatEventProducer = chatEventProducer;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/connect")
    public ResponseEntity<String> onConnect(
            @RequestBody(required = false) String rawPayload
    ) {
        log.info("WS_CONNECT | connectionId={}", rawPayload);
        Map<String, String> map = new HashMap<>();
        Matcher matcher = Pattern.compile("\"(\\w+)\"\\s*:\\s*\"([^\"]*)\"").matcher(rawPayload);
        while (matcher.find()) {
            map.put(matcher.group(1), matcher.group(2));
        }
        String connectionId = map.get("connectionId");
        String noteId = map.get("noteId");

        collaborationService.registerConnection(connectionId, noteId);
        return ResponseEntity.ok("CONNECTED");
    }

    @PostMapping("/disconnect")
    public ResponseEntity<String> onDisconnect(
            @RequestParam(value = "connectionId", required = false) String queryConnId,
            @RequestBody(required = false) String rawPayload,
            HttpServletRequest request
    ) {
        String connectionId = firstNonBlank(
                queryConnId,
                headerIgnoreCase(request, "x-connection-id", "connectionid", "connection-id"),
                extractJsonField(rawPayload, "connectionId")
        );

        log.info("WS_DISCONNECT | connectionId={}", connectionId);
        if (!isBlank(connectionId)) {
            collaborationService.removeConnection(connectionId);
        }
        return ResponseEntity.ok("DISCONNECTED");
    }

    @PostMapping("/send")
    public ResponseEntity<?> sendMessage(@RequestBody JsonNode payload) {
        log.info("[WS_SEND] Incoming payload: {}", payload);
        JsonNode body = payload.has("body")
                ? payload.get("body")
                : payload;

        log.info("[WS_SEND] Extracted body: {}", body);
        NoteChatMessageDto dto =
                objectMapper.convertValue(body, NoteChatMessageDto.class);

        if (dto.getNoteId() == null || dto.getNoteId().isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "noteId is required"));
        }

        if (dto.getSenderId() == null || dto.getSenderId().isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "senderId is required"));
        }

        chatEventProducer.publishChatEvent(dto);
        return ResponseEntity.ok(Map.of(
                "status", "PUBLISHED",
                "noteId", dto.getNoteId()
        ));
    }

    @GetMapping("/{noteId}/messages")
    public ResponseEntity<?> getMessages(
            @PathVariable String noteId,
            @RequestParam(defaultValue = "50") int limit) {

        if (limit < 1 || limit > 100) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Limit must be between 1 and 100"));
        }

        return ResponseEntity.ok(
                collaborationService.getChatMessages(noteId, limit)
        );
    }

    private String extractJsonField(String rawPayload, String fieldName) {
        if (isBlank(rawPayload)) {
            return null;
        }
        try {
            JsonNode node = objectMapper.readTree(rawPayload);
            if (node != null && node.has(fieldName) && !node.get(fieldName).isNull()) {
                String val = node.get(fieldName).asText();
                return isBlank(val) ? null : val.trim();
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String headerIgnoreCase(HttpServletRequest request, String... names) {
        for (String name : names) {
            String val = request.getHeader(name);
            if (!isBlank(val)) {
                return val.trim();
            }
        }
        return null;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (!isBlank(v)) {
                return v.trim();
            }
        }
        return null;
    }

    private boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}