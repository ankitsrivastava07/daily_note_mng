package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/collaboration")
public class NoteCollaborationController {

    private static final Logger log =
            LoggerFactory.getLogger(NoteCollaborationController.class);

    private final NoteCollaborationService collaborationService;
    private final ObjectMapper objectMapper;

    public NoteCollaborationController(
            NoteCollaborationService collaborationService,
            ObjectMapper objectMapper) {

        this.collaborationService = collaborationService;
        this.objectMapper = objectMapper;
    }

    // Chat history
    @GetMapping({
            "/ws/{noteId}/messages",
            "/notes/{noteId}/messages"
    })
    public ResponseEntity<List<NoteChatMessageDto>> getChatHistory(
            @PathVariable String noteId,
            @RequestParam(defaultValue = "50") int limit) {

        long startTime = System.currentTimeMillis();

        log.info("[GET_HISTORY] Request received | noteId={} limit={}",
                noteId, limit);

        try {
            List<NoteChatMessageDto> history =
                    collaborationService.getChatMessages(noteId, limit);

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[GET_HISTORY] Successfully fetched history | noteId={} messageCount={} elapsedMs={}",
                    noteId,
                    history != null ? history.size() : 0,
                    elapsed
            );

            log.debug("[GET_HISTORY] History response | noteId={} messages={}",
                    noteId, history);

            return ResponseEntity.ok(history);

        } catch (Exception ex) {

            long elapsed = System.currentTimeMillis() - startTime;

            log.error(
                    "[GET_HISTORY] Failed to fetch chat history | noteId={} elapsedMs={}",
                    noteId, elapsed, ex
            );

            throw ex;
        }
    }

    // WebSocket connect
    @PostMapping(value = "/ws/connect", consumes = "*/*")
    public ResponseEntity<String> onConnect(
            @RequestBody String rawPayload) throws Exception {

        long startTime = System.currentTimeMillis();

        log.info("[WS_CONNECT] Request received | payloadLength={}",
                rawPayload != null ? rawPayload.length() : 0);

        log.info("[WS_CONNECT] Raw payload={}", rawPayload);

        try {
            JsonNode payload = objectMapper.readTree(rawPayload);

            String connectionId =
                    payload.path("connectionId").asText("");

            String noteId =
                    payload.path("noteId").asText("");

            log.debug(
                    "[WS_CONNECT] Parsed payload | connectionId={} noteId={}",
                    connectionId, noteId
            );

            if (connectionId.isBlank() || noteId.isBlank()) {

                log.info(
                        "[WS_CONNECT] Validation failed | connectionIdPresent={} noteIdPresent={}",
                        !connectionId.isBlank(),
                        !noteId.isBlank()
                );

                return ResponseEntity.badRequest()
                        .body("connectionId and noteId are required");
            }

            log.info(
                    "[WS_CONNECT] Registering connection | connectionId={} noteId={}",
                    connectionId, noteId
            );

            collaborationService.registerConnection(connectionId, noteId);

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_CONNECT] Connection registered successfully | connectionId={} noteId={} elapsedMs={}",
                    connectionId, noteId, elapsed
            );

            return ResponseEntity.ok("CONNECTED");

        } catch (Exception ex) {

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_CONNECT] Failed to register connection | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex
            );

            throw ex;
        }
    }

    // WebSocket disconnect
    @PostMapping(value = "/ws/disconnect", consumes = "*/*")
    public ResponseEntity<String> onDisconnect(
            @RequestBody(required = false) String rawPayload)
            throws Exception {

        long startTime = System.currentTimeMillis();

        boolean payloadPresent =
                rawPayload != null && !rawPayload.isBlank();

        log.info(
                "[WS_DISCONNECT] Request received | payloadPresent={} payloadLength={}",
                payloadPresent,
                rawPayload != null ? rawPayload.length() : 0
        );

        log.debug("[WS_DISCONNECT] Raw payload={}", rawPayload);

        try {
            if (!payloadPresent) {

                log.warn(
                        "[WS_DISCONNECT] Empty payload received. Skipping connection removal"
                );

                return ResponseEntity.ok("DISCONNECTED");
            }

            JsonNode payload = objectMapper.readTree(rawPayload);

            String connectionId =
                    payload.path("connectionId").asText("");

            log.debug(
                    "[WS_DISCONNECT] Parsed payload | connectionId={}",
                    connectionId
            );

            if (connectionId.isBlank()) {

                log.warn(
                        "[WS_DISCONNECT] Connection removal skipped because connectionId is blank"
                );

                return ResponseEntity.ok("DISCONNECTED");
            }

            log.info(
                    "[WS_DISCONNECT] Removing connection | connectionId={}",
                    connectionId
            );

            collaborationService.removeConnectionByConnectionId(connectionId);

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_DISCONNECT] Connection removed successfully | connectionId={} elapsedMs={}",
                    connectionId, elapsed
            );

            return ResponseEntity.ok("DISCONNECTED");

        } catch (Exception ex) {

            long elapsed = System.currentTimeMillis() - startTime;

            log.error(
                    "[WS_DISCONNECT] Failed to process disconnect | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex
            );

            throw new RuntimeException(
                    "Failed to process WS disconnect", ex);
        }
    }

    // Send chat message
    @PostMapping(value = "/ws/send", consumes = "*/*")
    public ResponseEntity<String> onSendMessage(
            @RequestBody String rawPayload) throws Exception {

        long startTime = System.currentTimeMillis();

        log.info("[WS_SEND] Request received | payloadLength={}",
                rawPayload != null ? rawPayload.length() : 0);

        log.debug("[WS_SEND] Raw payload={}", rawPayload);

        try {
            JsonNode payload = objectMapper.readTree(rawPayload);

            JsonNode body = payload.has("body")
                    ? payload.path("body")
                    : payload;

            String noteId = body.path("noteId").asText("");
            String senderId = body.path("senderId").asText("");
            String message = body.path("message").asText("");

            log.debug(
                    "[WS_SEND] Extracted message details | noteId={} senderId={} messageLength={} hasBodyNode={}",
                    noteId,
                    senderId,
                    message.length(),
                    !body.isMissingNode()
            );

            if (noteId.isBlank() || senderId.isBlank()) {

                log.warn(
                        "[WS_SEND] Validation failed | noteIdPresent={} senderIdPresent={}",
                        !noteId.isBlank(),
                        !senderId.isBlank()
                );

                return ResponseEntity.badRequest()
                        .body("noteId and senderId are required");
            }

            AttachmentMetadataDto attachment = null;

            JsonNode attachmentNode = body.path("attachment");

            if (!attachmentNode.isMissingNode()
                    && !attachmentNode.isNull()) {

                attachment = new AttachmentMetadataDto(
                        attachmentNode.path("fileName").asText(null),
                        attachmentNode.path("objectKey").asText(null),
                        attachmentNode.path("contentType").asText(null),
                        attachmentNode.hasNonNull("fileSizeBytes")
                                ? attachmentNode.get("fileSizeBytes").asLong()
                                : null
                );

                log.info(
                        "[WS_SEND] Attachment parsed | noteId={} senderId={} fileName={} objectKey={} contentType={} fileSizeBytes={}",
                        noteId,
                        senderId,
                        attachment.getFileName(),
                        attachment.getObjectKey(),
                        attachment.getContentType(),
                        attachment.getFileSizeBytes()
                );

            } else {

                log.debug(
                        "[WS_SEND] No attachment found | noteId={} senderId={}",
                        noteId, senderId
                );
            }

            if (message.isBlank() && attachment == null) {

                log.warn(
                        "[WS_SEND] Message rejected | both message and attachment are empty | noteId={} senderId={}",
                        noteId, senderId
                );

                return ResponseEntity.badRequest()
                        .body("Message or attachment is required");
            }

            String eventId = UUID.randomUUID().toString();
            String messageId = UUID.randomUUID().toString();
            String correlationId = UUID.randomUUID().toString();

            long timestamp = Instant.now().toEpochMilli();

            NoteChatMessageDto event = new NoteChatMessageDto(
                    eventId,
                    messageId,
                    noteId,
                    senderId,
                    message,
                    attachment,
                    timestamp
            );

            event.setCorrelationId(correlationId);

            log.info(
                    "[WS_SEND] Processing chat message | eventId={} messageId={} correlationId={} noteId={} senderId={} hasAttachment={}",
                    eventId,
                    messageId,
                    correlationId,
                    noteId,
                    senderId,
                    attachment != null
            );

            log.debug("[WS_SEND] Event DTO | event={}", event);

            collaborationService.processAndBroadcast(event);

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_SEND] Message processed successfully | eventId={} messageId={} correlationId={} noteId={} elapsedMs={}",
                    eventId,
                    messageId,
                    correlationId,
                    noteId,
                    elapsed
            );

            return ResponseEntity.ok("SENT");

        } catch (Exception ex) {

            long elapsed = System.currentTimeMillis() - startTime;

            log.error(
                    "[WS_SEND] Failed to process chat message | elapsedMs={} rawPayload={}",
                    elapsed, rawPayload, ex
            );

            throw ex;
        }
    }
}
