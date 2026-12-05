package com.daily_notes.notes.collaboration.service;

import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.apigatewaymanagementapi.ApiGatewayManagementApiClient;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.ApiGatewayManagementApiException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.GoneException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.PostToConnectionRequest;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.*;

import java.net.URI;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class NoteCollaborationService {

    private static final Logger log = LoggerFactory.getLogger(NoteCollaborationService.class);

    private final DynamoDbClient dynamoDbClient;
    private final ObjectMapper objectMapper;

    @Value("${app.ws.connections-table:dnm_note_ws_connections}")
    private String connectionsTable;

    @Value("${app.ws.messages-table:dnm_note_chat_messages}")
    private String messagesTable;

    @Value("${app.ws.callback-endpoint:https://pa6jf3rdwi.execute-api.ap-south-1.amazonaws.com/prod}")
    private String callbackEndpoint;

    public NoteCollaborationService(DynamoDbClient dynamoDbClient, ObjectMapper objectMapper) {
        this.dynamoDbClient = dynamoDbClient;
        this.objectMapper = objectMapper;
    }

    public void registerConnection(String connectionId, String noteId) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("connectionId", AttributeValue.builder().s(connectionId).build());
        item.put("noteId", AttributeValue.builder().s(noteId).build());
        item.put("connectedAt", AttributeValue.builder().s(Instant.now().toString()).build());

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(connectionsTable)
                .item(item)
                .build());

        log.info("Registered WS connection in DynamoDB | table={} connectionId={} noteId={}",
                connectionsTable, connectionId, noteId);
    }

    public void removeConnection(String connectionId) {
        dynamoDbClient.deleteItem(DeleteItemRequest.builder()
                .tableName(connectionsTable)
                .key(Map.of("connectionId", AttributeValue.builder().s(connectionId).build()))
                .build());

        log.info("Removed WS connection from DynamoDB | connectionId={}", connectionId);
    }

    public void persistMessage(NoteChatMessageDto event) {
        long ts = event.getTimestamp() != null ? event.getTimestamp() : Instant.now().toEpochMilli();
        String noteId = safeString(event.getNoteId());
        String senderId = safeString(event.getSenderId());
        String message = safeString(event.getMessage());

        Map<String, AttributeValue> item = new HashMap<>();
        item.put("noteId", AttributeValue.builder().s(noteId).build());
        item.put("timestamp", AttributeValue.builder().s(String.valueOf(ts)).build());
        item.put("senderId", AttributeValue.builder().s(senderId).build());
        item.put("message", AttributeValue.builder().s(message).build());

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(messagesTable)
                .item(item)
                .build());

        log.info("Persisted note chat message in DynamoDB | table={} noteId={} senderId={} timestamp={}",
                messagesTable, noteId, senderId, ts);
    }

    private String safeString(String value) {
        return value != null ? value : "";
    }

    public void broadcastToNote(NoteChatMessageDto event) {
        ScanResponse scan = dynamoDbClient.scan(
                ScanRequest.builder()
                        .tableName(connectionsTable)
                        .filterExpression("noteId = :nid")
                        .expressionAttributeValues(Map.of(
                                ":nid", AttributeValue.builder().s(event.getNoteId()).build()
                        ))
                        .build()
        );

        List<Map<String, AttributeValue>> items = scan.items();
        if (items == null || items.isEmpty()) {
            log.info("No active WS connections for noteId={}", event.getNoteId());
            return;
        }

        try (ApiGatewayManagementApiClient apiGwClient = ApiGatewayManagementApiClient.builder()
                .endpointOverride(URI.create(callbackEndpoint))
                .build()) {

            byte[] payloadBytes = objectMapper.writeValueAsBytes(event);
            SdkBytes data = SdkBytes.fromByteArray(payloadBytes);

            for (Map<String, AttributeValue> item : items) {
                AttributeValue connAttr = item.get("connectionId");
                if (connAttr == null || connAttr.s() == null || connAttr.s().isBlank()) {
                    continue;
                }
                String connId = connAttr.s();
                try {
                    apiGwClient.postToConnection(PostToConnectionRequest.builder()
                            .connectionId(connId)
                            .data(data)
                            .build());
                    log.info("Pushed WS message to connectionId={} noteId={}", connId, event.getNoteId());
                } catch (GoneException e) {
                    log.warn("Stale WS connection (410 Gone), deleting connectionId={}", connId);
                    removeConnection(connId);
                } catch (ApiGatewayManagementApiException ex) {
                    log.error("Failed to push WS message to connectionId={}", connId, ex);
                }
            }
        } catch (Exception e) {
            log.error("Broadcast error for noteId={}", event.getNoteId(), e);
        }
    }

    public List<NoteChatMessageDto> getChatMessages(String noteId, int limit) {
        if (noteId == null || noteId.isBlank()) {
            throw new IllegalArgumentException("noteId cannot be blank");
        }

        int safeLimit = Math.max(1, Math.min(limit, 100));

        QueryRequest queryRequest = QueryRequest.builder()
                .tableName(messagesTable)
                .keyConditionExpression("noteId = :noteId")
                .expressionAttributeValues(Map.of(
                        ":noteId", AttributeValue.builder()
                                .s(noteId)
                                .build()
                ))
                .scanIndexForward(false)
                .limit(safeLimit)
                .build();

        QueryResponse response = dynamoDbClient.query(queryRequest);

        return response.items()
                .stream()
                .map(this::toChatMessageDto)
                .sorted(Comparator.comparing(
                        NoteChatMessageDto::getTimestamp,
                        Comparator.nullsLast(Comparator.naturalOrder())
                ))
                .collect(Collectors.toList());
    }

    private NoteChatMessageDto toChatMessageDto(
            Map<String, AttributeValue> item) {

        NoteChatMessageDto dto = new NoteChatMessageDto();

        dto.setNoteId(getStringValue(item, "noteId"));
        dto.setSenderId(getStringValue(item, "senderId"));
        dto.setMessage(getStringValue(item, "message"));

        AttributeValue timestampValue = item.get("timestamp");

        if (timestampValue != null) {
            String timestamp = timestampValue.s();

            if (timestamp != null && !timestamp.isBlank()) {
                dto.setTimestamp(Long.parseLong(timestamp));
            }
        }

        return dto;
    }

    private String getStringValue(
            Map<String, AttributeValue> item,
            String key) {

        AttributeValue value = item.get(key);

        return value != null ? value.s() : null;
    }

    public void processAndBroadcast(NoteChatMessageDto event) {
        persistMessage(event);
        broadcastToNote(event);
    }
}