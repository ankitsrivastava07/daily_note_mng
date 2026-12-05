package com.daily_notes.notes.collaboration.service;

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
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.DeleteItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.net.URI;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("noteId", AttributeValue.builder().s(event.getNoteId()).build());
        item.put("timestamp", AttributeValue.builder().s(String.valueOf(ts)).build());
        item.put("senderId", AttributeValue.builder().s(event.getSenderId()).build());
        item.put("message", AttributeValue.builder().s(event.getMessage()).build());

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(messagesTable)
                .item(item)
                .build());

        log.info("Persisted note chat message in DynamoDB | table={} noteId={} timestamp={}",
                messagesTable, event.getNoteId(), ts);
    }

    public void broadcastToNote(NoteChatMessageDto event) {
        ScanResponse scan = dynamoDbClient.scan(ScanRequest.builder()
                .tableName(connectionsTable)
                .filterExpression("noteId = :nid")
                .expressionAttributeValues(Map.of(
                        ":nid", AttributeValue.builder().s(event.getNoteId()).build()
                ))
                .build());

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
                } catch (Exception e) {
                    log.error("Failed to push WS message to connectionId={}", connId, e);
                }
            }
        } catch (Exception e) {
            log.error("Broadcast error for noteId={}", event.getNoteId(), e);
        }
    }

    public void processAndBroadcast(NoteChatMessageDto event) {
        persistMessage(event);
        broadcastToNote(event);
    }
}