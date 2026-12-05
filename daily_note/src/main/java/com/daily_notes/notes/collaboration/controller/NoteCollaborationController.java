package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.kafka.producer.NoteChatEventProducer;
import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/collaboration")
public class NoteCollaborationController {
    private static final Logger log = LoggerFactory.getLogger(NoteCollaborationController.class);

    private final NoteCollaborationService collaborationService;
    private final NoteChatEventProducer eventProducer;
    private final ObjectMapper objectMapper;

    public NoteCollaborationController(
            NoteCollaborationService collaborationService,
            NoteChatEventProducer eventProducer,
            ObjectMapper objectMapper) {
        this.collaborationService = collaborationService;
        this.eventProducer = eventProducer;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/notes/{noteId}/messages")
    public ResponseEntity<List<NoteChatMessageDto>> getChatHistory(@PathVariable String noteId) {
        long startTime = System.currentTimeMillis();
        log.info("[GET_HISTORY] Request received | noteId={}", noteId);

        if (noteId == null || noteId.isBlank()) {
            log.warn("[GET_HISTORY] Received null or blank noteId");
        }

        try {
            List<NoteChatMessageDto> history = collaborationService.getHistory(noteId);
            long elapsed = System.currentTimeMillis() - startTime;
            log.info("[GET_HISTORY] Successfully fetched history | noteId={} messageCount={} elapsedMs={}",
                    noteId, history != null ? history.size() : 0, elapsed);
            return ResponseEntity.ok(history);
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[GET_HISTORY] Failed to fetch chat history | noteId={} elapsedMs={}", noteId, elapsed, ex);
            throw ex;
        }
    }

    @PostMapping(value = "/ws/connect", consumes = "*/*")
    public ResponseEntity<String> onConnect(
            @RequestParam(name = "noteId", required = false) String queryNoteId,
            @RequestParam(name = "connectionId", required = false) String queryConnectionId,
            @RequestHeader Map<String, String> headers,
            @RequestBody(required = false) String rawPayload) {

        log.info("WebSocket connect received | queryNoteId={} queryConnId={} rawPayload={}",
                queryNoteId, queryConnectionId, rawPayload);

        if (queryConnectionId == null ||
                queryNoteId == null
                || queryConnectionId.isBlank() || queryNoteId.isBlank()) {
            log.warn("Connect missing IDs | connectionId={} noteId={}", queryConnectionId, queryNoteId);
            if (queryConnectionId != null && !queryConnectionId.isBlank()) {
                collaborationService
                        .registerConnection(queryNoteId.isBlank() ? "DEFAULT" : queryNoteId, queryConnectionId);
            }
            return ResponseEntity.ok("CONNECTED");
        }

        JsonNode payload = parseJsonSafe(rawPayload);

        String connectionId = firstNonBlank(
                queryConnectionId,
                headerIgnoreCase(headers, "x-amzn-connection-id"),
                headerIgnoreCase(headers, "x-connection-id"),
                payload != null ? payload.path("connectionId").asText("") : "",
                payload != null ? payload.path("requestContext").path("connectionId").asText("") : ""
        );

        String noteId = firstNonBlank(
                queryNoteId,
                payload != null ? payload.path("noteId").asText("") : "",
                payload != null ? payload.path("queryStringParameters").path("noteId").asText("") : ""
        );

        if (connectionId.isBlank() || noteId.isBlank()) {
            log.warn("Connect missing connectionId or noteId | connectionId={} noteId={}", connectionId, noteId);
            // Agar API Gateway route mapping mein noteId query param nahi aa raha, toh 200 return karke
            // connection drop na ho iska dhyaan rakhein, ya API Gateway integration mapping mein noteId pass karein.
            if (!connectionId.isBlank()) {
                collaborationService.registerConnection("DEFAULT", connectionId);
                return ResponseEntity.ok("CONNECTED");
            }
            return ResponseEntity.badRequest().body("Missing connectionId or noteId");
        }

        collaborationService.registerConnection(noteId, connectionId);
        log.info("WS connection registered | noteId={} | connectionId={}", noteId, connectionId);
        return ResponseEntity.ok("CONNECTED");
    }

    @PostMapping(value = "/ws/disconnect", consumes = "*/*")
    public ResponseEntity<String> onDisconnect(
            @RequestParam(name = "noteId", required = false) String queryNoteId,
            @RequestParam(name = "connectionId", required = false) String queryConnectionId,
            @RequestHeader Map<String, String> headers,
            @RequestBody(required = false) String rawPayload) {

        log.info("WebSocket disconnect received | queryNoteId={} queryConnId={} rawPayload={}",
                queryNoteId, queryConnectionId, rawPayload);

        JsonNode payload = parseJsonSafe(rawPayload);

        String connectionId = firstNonBlank(
                queryConnectionId,
                headerIgnoreCase(headers, "x-amzn-connection-id"),
                headerIgnoreCase(headers, "x-connection-id"),
                payload != null ? payload.path("connectionId").asText("") : "",
                payload != null ? payload.path("requestContext").path("connectionId").asText("") : ""
        );

        String noteId = firstNonBlank(
                queryNoteId,
                payload != null ? payload.path("noteId").asText("") : ""
        );

        if (!connectionId.isBlank()) {
            collaborationService.removeConnection(noteId, connectionId);
            log.info("WS connection removed | noteId={} | connectionId={}", noteId, connectionId);
        }

        return ResponseEntity.ok("DISCONNECTED");
    }

    @PostMapping(value = "/ws/send", consumes = "*/*")
    public ResponseEntity<String> onSendMessage(
            @RequestHeader Map<String, String> headers,
            @RequestBody(required = false) String rawPayload) throws Exception {

        log.info("[WS_SEND] Request received");

        if (rawPayload == null || rawPayload.isBlank()) {
            return ResponseEntity.badRequest().body("Empty send payload");
        }

        JsonNode payload = objectMapper.readTree(rawPayload);
        JsonNode body = payload.has("body") && payload.get("body").isObject()
                ? payload.get("body")
                : payload;

        ObjectNode msgNode = body.isObject()
                ? ((ObjectNode) body).deepCopy()
                : objectMapper.createObjectNode();

        String connectionId = firstNonBlank(
                headerIgnoreCase(headers, "x-amzn-connection-id"),
                headerIgnoreCase(headers, "x-connection-id"),
                payload.path("connectionId").asText(""),
                payload.path("requestContext").path("connectionId").asText(""),
                msgNode.path("connectionId").asText("")
        );

        String noteId = firstNonBlank(
                msgNode.path("noteId").asText(""),
                payload.path("noteId").asText("")
        );

        String senderId = firstNonBlank(
                msgNode.path("senderId").asText(""),
                msgNode.path("userId").asText(""),
                payload.path("senderId").asText(""),
                !connectionId.isBlank() ? connectionId : ""
        );

        String message = firstNonBlank(
                msgNode.path("message").asText(""),
                msgNode.path("content").asText("")
        );

        log.info("[WS_SEND] Parsed request | noteId={} senderId={} connectionId={} messageLength={}",
                noteId, senderId, connectionId, message.length());

        if (noteId.isBlank() || senderId.isBlank() || message.isBlank()) {
            log.warn("[WS_SEND] Validation failed | noteId={} senderId={} messageBlank={}",
                    noteId, senderId, message.isBlank());
            return ResponseEntity.badRequest().body("Missing noteId, senderId, or message");
        }

        msgNode.put("noteId", noteId);
        msgNode.put("senderId", senderId);
        msgNode.put("message", message);
        if (!msgNode.hasNonNull("id") && !msgNode.hasNonNull("messageId")) {
            msgNode.put("id", UUID.randomUUID().toString());
        }
        if (!msgNode.hasNonNull("timestamp") && !msgNode.hasNonNull("createdAt")) {
            msgNode.put("timestamp", Instant.now().toString());
        }

        NoteChatMessageDto event = objectMapper.treeToValue(msgNode, NoteChatMessageDto.class);

        log.info("[WS_SEND] Publishing chat event to Kafka | noteId={} senderId={}", noteId, senderId);
        eventProducer.publishChatEvent(event);
        log.info("[WS_SEND] Chat event published successfully | noteId={} senderId={}", noteId, senderId);

        return ResponseEntity.ok("SENT");
    }

    @PostMapping("/events/kafka")
    public ResponseEntity<String> onKafkaEvent(@RequestBody JsonNode kafkaEvent) {
        long startTime = System.currentTimeMillis();
        log.info("[KAFKA_EVENT] Batch event request received");

        try {
            JsonNode records = kafkaEvent.path("records");
            if (records.isMissingNode() || records.isNull() || !records.isObject()) {
                log.warn("[KAFKA_EVENT] 'records' field missing or not an object in Kafka event payload");
                return ResponseEntity.ok("PROCESSED");
            }

            final int[] totalRecords = {0};
            final int[] processedRecords = {0};

            records.fields().forEachRemaining(entry -> {
                String topicPartition = entry.getKey();
                JsonNode partitionRecords = entry.getValue();
                int countInPartition = partitionRecords.isArray() ? partitionRecords.size() : 0;
                totalRecords[0] += countInPartition;

                int idx = 0;
                for (JsonNode record : partitionRecords) {
                    idx++;
                    String base64Value = record.path("value").asText("");
                    try {
                        byte[] decodedBytes = Base64.getDecoder().decode(base64Value);
                        String decodedJson = new String(decodedBytes, StandardCharsets.UTF_8);

                        collaborationService.processAndBroadcast(decodedJson);
                        processedRecords[0]++;
                    } catch (Exception recordEx) {
                        log.error("[KAFKA_EVENT] Failed processing record | key={} index={}",
                                topicPartition, idx, recordEx);
                        throw recordEx;
                    }
                }
            });

            long elapsed = System.currentTimeMillis() - startTime;
            log.info("[KAFKA_EVENT] Batch processing completed | totalRecords={} processedRecords={} elapsedMs={}",
                    totalRecords[0], processedRecords[0], elapsed);

            return ResponseEntity.ok("PROCESSED");
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[KAFKA_EVENT] Failed to process Kafka event batch | elapsedMs={}", elapsed, ex);
            throw ex;
        }
    }

    private JsonNode parseJsonSafe(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readTree(raw);
        } catch (Exception e) {
            log.warn("Could not parse raw payload as JSON: {}", raw);
            return null;
        }
    }

    private String headerIgnoreCase(Map<String, String> headers, String targetKey) {
        if (headers == null || headers.isEmpty()) {
            return "";
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(targetKey)) {
                return entry.getValue() != null ? entry.getValue().trim() : "";
            }
        }
        return "";
    }

    private String firstNonBlank(String... values) {
        if (values == null) {
            return "";
        }
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }
}