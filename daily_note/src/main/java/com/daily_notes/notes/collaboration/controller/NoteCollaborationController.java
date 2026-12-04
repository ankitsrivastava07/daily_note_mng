package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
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
            log.debug("[GET_HISTORY] History payload summary | noteId={} messages={}", noteId, history);
            return ResponseEntity.ok(history);
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[GET_HISTORY] Failed to fetch chat history | noteId={} elapsedMs={}", noteId, elapsed, ex);
            throw ex;
        }
    }

    @PostMapping(value = "/ws/connect", consumes = "*/*")
    public ResponseEntity<String> onConnect(
            @RequestBody(required = false) String rawPayload) throws Exception {

        log.info("WebSocket connect payload received: {}", rawPayload);

        if (rawPayload == null || rawPayload.isBlank()) {
            log.error("WebSocket connect request body is empty");
            return ResponseEntity.badRequest().body("Empty connect payload");
        }

        JsonNode payload = objectMapper.readTree(rawPayload);

        String connectionId =
                payload.path("connectionId").asText("");

        String noteId =
                payload.path("noteId").asText("");

        if (connectionId.isBlank() || noteId.isBlank()) {
            log.error("Invalid WebSocket connect payload: {}", rawPayload);
            return ResponseEntity.badRequest()
                    .body("Missing connectionId or noteId");
        }

        collaborationService.registerConnection(noteId, connectionId);

        log.info("WS connection registered | noteId={} | connectionId={}",
                noteId, connectionId);

        return ResponseEntity.ok("CONNECTED");
    }


    @PostMapping(value = "/ws/disconnect", consumes = "*/*")
    public ResponseEntity<String> onDisconnect(
            @RequestBody(required = false) String rawPayload) throws Exception {

        log.info("WebSocket disconnect payload received: {}", rawPayload);

        if (rawPayload == null || rawPayload.isBlank()) {
            log.warn("Empty disconnect payload received");
            return ResponseEntity.ok("DISCONNECTED");
        }

        JsonNode payload = objectMapper.readTree(rawPayload);

        String connectionId =
                payload.path("connectionId").asText("");

        String noteId =
                payload.path("noteId").asText("");

        if (connectionId.isBlank() || noteId.isBlank()) {
            log.warn("Invalid disconnect payload: {}", rawPayload);
            return ResponseEntity.ok("DISCONNECTED");
        }

        collaborationService.removeConnection(noteId, connectionId);

        log.info("WS connection removed | noteId={} | connectionId={}",
                noteId, connectionId);

        return ResponseEntity.ok("DISCONNECTED");
    }

    @PostMapping(value = "/ws/send", consumes = "*/*")
    public ResponseEntity<String> onSendMessage(
            @RequestBody String rawPayload) throws Exception {

        log.info("[WS_SEND] Request received");

        JsonNode payload = objectMapper.readTree(rawPayload);

        JsonNode body = payload.has("body")
                ? payload.path("body")
                : payload;

        String noteId = body.path("noteId").asText("");
        String senderId = body.path("senderId").asText("");
        String message = body.path("message").asText("");

        log.info("[WS_SEND] Parsed request | noteId={} senderId={} messageLength={}",
                noteId, senderId, message.length());

        if (noteId.isBlank() || senderId.isBlank()) {
            log.warn("[WS_SEND] Validation failed | noteId={} senderId={}",
                    noteId, senderId);

            return ResponseEntity.badRequest()
                    .body("Missing noteId or senderId");
        }

        NoteChatMessageDto event = objectMapper.treeToValue(
                body,
                NoteChatMessageDto.class
        );

        log.info("[WS_SEND] Publishing chat event to Kafka | noteId={} senderId={}",
                noteId, senderId);

        eventProducer.publishChatEvent(event);

        log.info("[WS_SEND] Chat event published successfully | noteId={} senderId={}",
                noteId, senderId);

        return ResponseEntity.ok("SENT");
    }

    @PostMapping("/events/kafka")
    public ResponseEntity<String> onKafkaEvent(@RequestBody JsonNode kafkaEvent) {
        long startTime = System.currentTimeMillis();
        log.info("[KAFKA_EVENT] Batch event request received");
        log.debug("[KAFKA_EVENT] Raw Kafka event JSON={}", kafkaEvent);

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

                log.info("[KAFKA_EVENT] Processing topic/partition | key={} recordCount={}",
                        topicPartition, countInPartition);

                int idx = 0;
                for (JsonNode record : partitionRecords) {
                    idx++;
                    String base64Value = record.path("value").asText("");
                    log.debug("[KAFKA_EVENT] Decoding record | key={} index={} base64Length={}",
                            topicPartition, idx, base64Value.length());

                    try {
                        byte[] decodedBytes = Base64.getDecoder().decode(base64Value);
                        String decodedJson = new String(decodedBytes, StandardCharsets.UTF_8);

                        log.debug("[KAFKA_EVENT] Decoded record JSON | key={} index={} payload={}",
                                topicPartition, idx, decodedJson);
                        log.info("[KAFKA_EVENT] Broadcasting decoded event | key={} index={}",
                                topicPartition, idx);

                        collaborationService.processAndBroadcast(decodedJson);
                        processedRecords[0]++;

                        log.debug("[KAFKA_EVENT] Successfully processed record | key={} index={}",
                                topicPartition, idx);
                    } catch (Exception recordEx) {
                        log.error("[KAFKA_EVENT] Failed processing record | key={} index={} base64Value={}",
                                topicPartition, idx, base64Value, recordEx);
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
}