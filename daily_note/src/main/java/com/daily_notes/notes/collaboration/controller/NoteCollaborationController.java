package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.kafka.producer.NoteChatEventProducer;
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
    public ResponseEntity<String> onConnect(@RequestBody String rawPayload) throws Exception {
        long startTime = System.currentTimeMillis();
        log.info("[WS_CONNECT] Request received | payloadLength={}",
                rawPayload != null ? rawPayload.length() : 0);
        log.debug("[WS_CONNECT] Raw payload={}", rawPayload);

        try {
            JsonNode payload = objectMapper.readTree(rawPayload);
            String connectionId = payload.path("connectionId").asText("");
            String rawNoteId = payload.path("noteId").asText("global");
            String noteId = rawNoteId.isBlank() ? "global" : rawNoteId;

            if (connectionId.isBlank()) {
                log.warn("[WS_CONNECT] connectionId is missing or blank in payload | rawNoteId={} resolvedNoteId={}",
                        rawNoteId, noteId);
            }
            if (rawNoteId.isBlank()) {
                log.debug("[WS_CONNECT] noteId was blank, defaulting to 'global'");
            }

            log.info("[WS_CONNECT] Registering connection | noteId={} connectionId={}", noteId, connectionId);
            collaborationService.registerConnection(noteId, connectionId);

            long elapsed = System.currentTimeMillis() - startTime;
            log.info("[WS_CONNECT] WS Connected successfully | noteId={} connectionId={} elapsedMs={}",
                    noteId, connectionId, elapsed);
            return ResponseEntity.ok("CONNECTED");
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[WS_CONNECT] Failed to process WS connect | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex);
            throw ex;
        }
    }

    @PostMapping(value = "/ws/disconnect", consumes = "*/*")
    public ResponseEntity<String> onDisconnect(
            @RequestBody(required = false) String rawPayload) {
        long startTime = System.currentTimeMillis();
        boolean payloadPresent = rawPayload != null && !rawPayload.isBlank();

        log.info("[WS_DISCONNECT] Request received | payloadPresent={} payloadLength={}",
                payloadPresent, rawPayload != null ? rawPayload.length() : 0);
        log.debug("[WS_DISCONNECT] Raw payload={}", rawPayload);

        try {
            if (!payloadPresent) {
                log.warn("[WS_DISCONNECT] Received empty or null payload; returning DISCONNECTED");
                return ResponseEntity.ok("DISCONNECTED");
            }

            JsonNode payload = objectMapper.readTree(rawPayload);
            String connectionId = payload.path("connectionId").asText("");
            String rawNoteId = payload.path("noteId").asText("global");
            String noteId = rawNoteId.isBlank() ? "global" : rawNoteId;

            log.debug("[WS_DISCONNECT] Parsed fields | rawNoteId={} resolvedNoteId={} connectionId={}",
                    rawNoteId, noteId, connectionId);

            if (connectionId.isBlank()) {
                log.warn("[WS_DISCONNECT] Skipped removal: connectionId is missing or blank | noteId={}", noteId);
                return ResponseEntity.ok("DISCONNECTED");
            }

            if (rawNoteId.isBlank()) {
                log.debug("[WS_DISCONNECT] noteId was blank, defaulting to 'global' | connectionId={}", connectionId);
            }

            log.info("[WS_DISCONNECT] Removing WS connection | noteId={} connectionId={}", noteId, connectionId);
            collaborationService.removeConnection(noteId, connectionId);

            long elapsed = System.currentTimeMillis() - startTime;
            log.info("[WS_DISCONNECT] WS disconnected successfully | noteId={} connectionId={} elapsedMs={}",
                    noteId, connectionId, elapsed);

            return ResponseEntity.ok("DISCONNECTED");

        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[WS_DISCONNECT] WS disconnect processing failed | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex);
            throw new RuntimeException("Failed to process WS disconnect", ex);
        }
    }

    @PostMapping(value = "/ws/send", consumes = "*/*")
    public ResponseEntity<String> onSendMessage(@RequestBody String rawPayload) throws Exception {
        long startTime = System.currentTimeMillis();
        log.info("[WS_SEND] Request received | payloadLength={}",
                rawPayload != null ? rawPayload.length() : 0);
        log.debug("[WS_SEND] Raw payload={}", rawPayload);

        try {
            JsonNode payload = objectMapper.readTree(rawPayload);
            JsonNode body = payload.path("body");

            String noteId = body.path("noteId").asText(payload.path("noteId").asText("global"));
            if (noteId == null || noteId.isBlank()) {
                log.warn("[WS_SEND] Resolved noteId is blank, falling back to 'global'");
                noteId = "global";
            }

            String senderId = body.path("senderId").asText("ankit0397");
            String messageText = body.path("message").asText("");

            log.debug("[WS_SEND] Extracted message metadata | noteId={} senderId={} messageLength={} hasBodyNode={}",
                    noteId, senderId, messageText.length(), !body.isMissingNode());

            AttachmentMetadataDto attachment = null;
            if (body.has("attachment") && !body.get("attachment").isNull()) {
                JsonNode att = body.get("attachment");
                String fileName = att.path("fileName").asText("");
                String objectKey = att.path("objectKey").asText("");
                String contentType = att.path("contentType").asText("");
                Long fileSizeBytes = att.has("fileSizeBytes") && !att.get("fileSizeBytes").isNull()
                        ? att.get("fileSizeBytes").asLong()
                        : null;

                attachment = new AttachmentMetadataDto(
                        fileName,
                        objectKey,
                        contentType,
                        fileSizeBytes,
                        null
                );

                log.info("[WS_SEND] Attachment parsed | noteId={} senderId={} fileName={} objectKey={} contentType={} fileSizeBytes={}",
                        noteId, senderId, fileName, objectKey, contentType, fileSizeBytes);
            } else {
                log.debug("[WS_SEND] No attachment present in message | noteId={} senderId={}", noteId, senderId);
            }

            String eventId = UUID.randomUUID().toString();
            String messageId = UUID.randomUUID().toString();
            String timestamp = String.valueOf(Instant.now().toEpochMilli());

            NoteChatMessageDto eventDto = new NoteChatMessageDto(
                    eventId,
                    messageId,
                    noteId,
                    senderId,
                    messageText,
                    attachment,
                    timestamp
            );

            log.info("[WS_SEND] Publishing chat event to Kafka | eventId={} messageId={} noteId={} senderId={} hasAttachment={}",
                    eventId, messageId, noteId, senderId, attachment != null);
            log.debug("[WS_SEND] Event DTO details | eventDto={}", eventDto);

            eventProducer.publishChatEvent(eventDto);

            long elapsed = System.currentTimeMillis() - startTime;
            log.info("[WS_SEND] Chat event published successfully | eventId={} messageId={} noteId={} elapsedMs={}",
                    eventId, messageId, noteId, elapsed);

            return ResponseEntity.ok("SENT");
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - startTime;
            log.error("[WS_SEND] Failed to process/publish send message | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex);
            throw ex;
        }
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