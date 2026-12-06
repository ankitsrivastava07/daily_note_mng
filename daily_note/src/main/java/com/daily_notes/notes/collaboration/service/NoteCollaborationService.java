package com.daily_notes.notes.collaboration.service;

import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.apigatewaymanagementapi.ApiGatewayManagementApiClient;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.GoneException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.PostToConnectionRequest;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.*;

import java.net.URI;
import java.time.Instant;
import java.util.*;

@Service
public class NoteCollaborationService {

    private static final Logger log =
            LoggerFactory.getLogger(NoteCollaborationService.class);

    private final DynamoDbClient dynamoDbClient;
    private final ObjectMapper objectMapper;

    @Value("${app.ws.connections-table:dnm_note_ws_connections}")
    private String connectionsTable;

    @Value("${app.ws.messages-table:dnm_note_chat_messages}")
    private String messagesTable;

    @Value("${app.ws.callback-endpoint}")
    private String callbackEndpoint;

    public NoteCollaborationService(
            DynamoDbClient dynamoDbClient,
            ObjectMapper objectMapper) {

        this.dynamoDbClient = dynamoDbClient;
        this.objectMapper = objectMapper;
    }

    public void registerConnection(String connectionId, String noteId) {

        if (isBlank(connectionId) || isBlank(noteId)) {
            throw new IllegalArgumentException(
                    "connectionId and noteId are required");
        }

        Map<String, AttributeValue> item = new HashMap<>();

        item.put("connectionId",
                AttributeValue.builder().s(connectionId).build());

        item.put("noteId",
                AttributeValue.builder().s(noteId).build());

        item.put("connectedAt",
                AttributeValue.builder()
                        .s(Instant.now().toString())
                        .build());

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(connectionsTable)
                .item(item)
                .build());

        log.info("WebSocket connection registered. noteId={}, connectionId={}",
                noteId, connectionId);
    }

    public void removeConnection(String noteId, String connectionId) {

        log.info("Removing stale connection | noteId={} connectionId={}",
                noteId, connectionId);

        Map<String, AttributeValue> key = new HashMap<>();
        key.put("noteId", AttributeValue.builder().s(noteId).build());
        key.put("connectionId", AttributeValue.builder().s(connectionId).build());

        dynamoDbClient.deleteItem(DeleteItemRequest.builder()
                .tableName(connectionsTable)
                .key(key)
                .build());

        log.info("Stale connection removed successfully | noteId={} connectionId={}",
                noteId, connectionId);
    }

    public void processAndBroadcast(NoteChatMessageDto event) {

        validateMessage(event);

        if (event.getTimestamp() == null) {
            event.setTimestamp(Instant.now().toEpochMilli());
        }

        if (isBlank(event.getEventId())) {
            event.setEventId(UUID.randomUUID().toString());
        }

        if (isBlank(event.getMessageId())) {
            event.setMessageId(UUID.randomUUID().toString());
        }

        persistMessage(event);
        broadcastToNote(event);
    }

    private void validateMessage(NoteChatMessageDto event) {

        if (event == null) {
            throw new IllegalArgumentException("Message cannot be null");
        }

        if (isBlank(event.getNoteId())) {
            throw new IllegalArgumentException("noteId is required");
        }

        if (isBlank(event.getSenderId())) {
            throw new IllegalArgumentException("senderId is required");
        }

        if (isBlank(event.getMessage())
                && event.getAttachment() == null) {
            throw new IllegalArgumentException(
                    "Message or attachment is required");
        }
    }

    public void persistMessage(NoteChatMessageDto event) {

        Map<String, AttributeValue> item = new HashMap<>();

        item.put("noteId",
                AttributeValue.builder().s(event.getNoteId()).build());

        item.put("timestamp",
                AttributeValue.builder()
                        .s(String.valueOf(event.getTimestamp()))
                        .build());

        item.put("eventId",
                AttributeValue.builder().s(event.getEventId()).build());

        item.put("messageId",
                AttributeValue.builder().s(event.getMessageId()).build());

        item.put("senderId",
                AttributeValue.builder().s(event.getSenderId()).build());

        item.put("message",
                AttributeValue.builder()
                        .s(event.getMessage() == null ? "" : event.getMessage())
                        .build());

        if (event.getAttachment() != null) {

            AttachmentMetadataDto attachment = event.getAttachment();

            Map<String, AttributeValue> attachmentMap = new HashMap<>();

            putIfNotNull(attachmentMap, "fileName", attachment.getFileName());
            putIfNotNull(attachmentMap, "objectKey", attachment.getObjectKey());
            putIfNotNull(attachmentMap, "contentType", attachment.getContentType());

            if (attachment.getFileSizeBytes() != null) {
                attachmentMap.put("fileSizeBytes",
                        AttributeValue.builder()
                                .n(String.valueOf(attachment.getFileSizeBytes()))
                                .build());
            }

            item.put("attachment",
                    AttributeValue.builder().m(attachmentMap).build());
        }

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(messagesTable)
                .item(item)
                .build());

        log.info("Chat message persisted. noteId={}, messageId={}",
                event.getNoteId(), event.getMessageId());
    }

    public void broadcastToNote(NoteChatMessageDto event) {
        long startTime = System.currentTimeMillis();

        log.info("[WS_BROADCAST] Started | noteId={}",
                event.getNoteId());

        try {
            Map<String, AttributeValue> values = new HashMap<>();

            values.put(":noteId",
                    AttributeValue.builder()
                            .s(event.getNoteId())
                            .build());

            QueryRequest request = QueryRequest.builder()
                    .tableName(connectionsTable)
                    .keyConditionExpression("noteId = :noteId")
                    .expressionAttributeValues(values)
                    .projectionExpression("noteId, connectionId")
                    .build();

            List<Map<String, AttributeValue>> connections = new ArrayList<>();

            QueryResponse response;

            do {
                response = dynamoDbClient.query(request);
                connections.addAll(response.items());

                Map<String, AttributeValue> lastKey =
                        response.lastEvaluatedKey();

                if (lastKey == null || lastKey.isEmpty()) {
                    break;
                }

                request = request.toBuilder()
                        .exclusiveStartKey(lastKey)
                        .build();

            } while (true);

            if (connections.isEmpty()) {
                log.info("No active connections for noteId={}",
                        event.getNoteId());

                return;
            }

            log.info("[WS_BROADCAST] Connections found | noteId={} count={}",
                    event.getNoteId(), connections.size());

            byte[] bytes = objectMapper.writeValueAsBytes(event);
            SdkBytes data = SdkBytes.fromByteArray(bytes);

            try (ApiGatewayManagementApiClient apiClient =
                         ApiGatewayManagementApiClient.builder()
                                 .endpointOverride(URI.create(callbackEndpoint))
                                 .build()) {

                for (Map<String, AttributeValue> connection : connections) {

                    AttributeValue connectionAttribute =
                            connection.get("connectionId");

                    if (connectionAttribute == null
                            || isBlank(connectionAttribute.s())) {

                        log.info("[WS_BROADCAST] Invalid connection record | noteId={}",
                                event.getNoteId());

                        continue;
                    }

                    String connectionId = connectionAttribute.s();

                    try {
                        apiClient.postToConnection(
                                PostToConnectionRequest.builder()
                                        .connectionId(connectionId)
                                        .data(data)
                                        .build());

                        log.debug("Message broadcasted to connectionId={}",
                                connectionId);

                    } catch (GoneException e) {

                        log.warn("Stale WebSocket connection. Removing {}",
                                connectionId);

                        try {
                            removeConnection(event.getNoteId(), connectionId);

                            log.info("[WS_BROADCAST] Stale connection removed | connectionId={}",
                                    connectionId);

                        } catch (Exception deleteException) {
                            log.error("Could not remove stale connectionId={}",
                                    connectionId, deleteException);
                        }

                    } catch (Exception e) {
                        log.error("Broadcast failed for connectionId={}",
                                connectionId, e);
                    }
                }
            }

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_BROADCAST] Completed | noteId={} connectionCount={} elapsedMs={}",
                    event.getNoteId(), connections.size(), elapsed);

        } catch (Exception e) {

            long elapsed = System.currentTimeMillis() - startTime;

            log.error("WebSocket broadcast failed for noteId={}",
                    event.getNoteId(), e);

            log.info("[WS_BROADCAST] Failed | noteId={} elapsedMs={}",
                    event.getNoteId(), elapsed);
        }
    }


    public List<NoteChatMessageDto> getChatMessages(
            String noteId,
            int limit) {

        if (isBlank(noteId)) {
            throw new IllegalArgumentException("noteId is required");
        }

        int safeLimit = Math.max(1, Math.min(limit, 100));

        QueryResponse response = dynamoDbClient.query(
                QueryRequest.builder()
                        .tableName(messagesTable)
                        .keyConditionExpression("noteId = :noteId")
                        .expressionAttributeValues(Map.of(
                                ":noteId",
                                AttributeValue.builder().s(noteId).build()))
                        .scanIndexForward(false)
                        .limit(safeLimit)
                        .build());

        List<NoteChatMessageDto> messages = new ArrayList<>();

        for (Map<String, AttributeValue> item : response.items()) {
            messages.add(toDto(item));
        }

        Collections.reverse(messages);

        return messages;
    }

    private NoteChatMessageDto toDto(
            Map<String, AttributeValue> item) {

        NoteChatMessageDto dto = new NoteChatMessageDto();

        dto.setNoteId(readString(item, "noteId"));
        dto.setEventId(readString(item, "eventId"));
        dto.setMessageId(readString(item, "messageId"));
        dto.setSenderId(readString(item, "senderId"));
        dto.setMessage(readString(item, "message"));

        String timestamp = readString(item, "timestamp");

        if (timestamp != null && !timestamp.isBlank()) {
            dto.setTimestamp(Long.parseLong(timestamp));
        }

        AttributeValue attachmentValue = item.get("attachment");

        if (attachmentValue != null && attachmentValue.hasM()) {

            Map<String, AttributeValue> map = attachmentValue.m();

            AttachmentMetadataDto attachment =
                    new AttachmentMetadataDto();

            attachment.setFileName(readString(map, "fileName"));
            attachment.setObjectKey(readString(map, "objectKey"));
            attachment.setContentType(readString(map, "contentType"));

            AttributeValue size = map.get("fileSizeBytes");

            if (size != null && size.n() != null) {
                attachment.setFileSizeBytes(Long.parseLong(size.n()));
            }

            dto.setAttachment(attachment);
        }

        return dto;
    }


    public void removeConnectionByConnectionId(String connectionId) {

        long startTime = System.currentTimeMillis();

        log.info(
                "[WS_DISCONNECT] Finding noteId for connectionId={}",
                connectionId
        );

        if (isBlank(connectionId)) {
            log.warn("[WS_DISCONNECT] Invalid connectionId. Removal skipped");
            return;
        }

        try {
            Map<String, AttributeValue> values = new HashMap<>();

            values.put(
                    ":connectionId",
                    AttributeValue.builder().s(connectionId).build()
            );

            ScanRequest request = ScanRequest.builder()
                    .tableName(connectionsTable)
                    .filterExpression("connectionId = :connectionId")
                    .expressionAttributeValues(values)
                    .build();

            boolean connectionFound = false;

            do {
                ScanResponse response = dynamoDbClient.scan(request);

                for (Map<String, AttributeValue> item : response.items()) {

                    AttributeValue noteIdAttribute = item.get("noteId");

                    if (noteIdAttribute == null || isBlank(noteIdAttribute.s())) {
                        log.warn(
                                "[WS_DISCONNECT] noteId missing for connectionId={}",
                                connectionId
                        );
                        continue;
                    }

                    String noteId = noteIdAttribute.s();

                    log.info(
                            "[WS_DISCONNECT] Found noteId={} connectionId={}",
                            noteId, connectionId
                    );

                    removeConnection(noteId, connectionId);

                    connectionFound = true;
                }

                Map<String, AttributeValue> lastKey =
                        response.lastEvaluatedKey();

                if (lastKey == null || lastKey.isEmpty()) {
                    break;
                }

                request = request.toBuilder()
                        .exclusiveStartKey(lastKey)
                        .build();

            } while (true);

            if (!connectionFound) {
                log.warn(
                        "[WS_DISCONNECT] No connection found | connectionId={}",
                        connectionId
                );
            }

            long elapsed = System.currentTimeMillis() - startTime;

            log.info(
                    "[WS_DISCONNECT] Cleanup completed | connectionId={} found={} elapsedMs={}",
                    connectionId, connectionFound, elapsed
            );

        } catch (Exception ex) {

            log.error(
                    "[WS_DISCONNECT] Failed to remove connection | connectionId={}",
                    connectionId, ex
            );

            throw ex;
        }
    }

    private String readString(
            Map<String, AttributeValue> item,
            String key) {

        AttributeValue value = item.get(key);

        return value == null ? null : value.s();
    }

    private void putIfNotNull(
            Map<String, AttributeValue> map,
            String key,
            String value) {

        if (value != null) {
            map.put(key, AttributeValue.builder().s(value).build());
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}