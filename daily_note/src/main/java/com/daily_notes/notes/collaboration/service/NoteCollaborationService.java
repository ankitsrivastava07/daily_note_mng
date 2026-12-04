package com.daily_notes.notes.collaboration.service;

import com.daily_notes.notes.collaboration.constants.CollaborationConstants;
import com.daily_notes.notes.collaboration.dto.AttachmentMetadataDto;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.apigatewaymanagementapi.ApiGatewayManagementApiClient;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.ApiGatewayManagementApiException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.GoneException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.PostToConnectionRequest;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.*;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class NoteCollaborationService {

    private static final Logger log = LoggerFactory.getLogger(NoteCollaborationService.class);

    private final DynamoDbClient dynamoDbClient;
    private final S3Presigner s3Presigner;
    private final ApiGatewayManagementApiClient wsClient;
    private final ObjectMapper objectMapper;
    private final String bucketName;

    public NoteCollaborationService(
            @Qualifier("collaborationDynamoDbClient") DynamoDbClient dynamoDbClient,
            @Qualifier("collaborationS3Presigner") S3Presigner s3Presigner,
            @Qualifier("collaborationWsClient") ApiGatewayManagementApiClient wsClient,
            ObjectMapper objectMapper,
            @Value("${aws.s3.bucket-name}") String bucketName) {
        this.dynamoDbClient = dynamoDbClient;
        this.s3Presigner = s3Presigner;
        this.wsClient = wsClient;
        this.objectMapper = objectMapper;
        this.bucketName = bucketName;
    }

    public void processAndBroadcast(String rawKafkaPayload) {
        try {
            NoteChatMessageDto event = objectMapper.readValue(rawKafkaPayload, NoteChatMessageDto.class);
            persistMessage(event);

            NoteChatMessageDto outboundEvent = event;
            if (event.attachment() != null && event.attachment().objectKey() != null) {
                String signedUrl = generatePresignedDownloadUrl(event.attachment().objectKey());
                outboundEvent = event.withAttachment(event.attachment().withDownloadUrl(signedUrl));
            }

            broadcastToRoom(outboundEvent.noteId(), outboundEvent, null);
        } catch (Exception ex) {
            log.error("Failed to process Kafka collaboration event", ex);
            throw new CollaborationServiceException("EVENT_CONSUME_ERROR", "Failed to process chat message", ex);
        }
    }

    private void persistMessage(NoteChatMessageDto event) throws Exception {
        Map<String, AttributeValue> item = new HashMap<>();
        putIfNotBlank(item, "noteId", event.noteId());
        putIfNotBlank(item, "eventId", event.eventId());
        putIfNotBlank(item, "senderId", event.senderId());
        putIfNotBlank(item, "message", event.message());

        String timestamp = (event.createdAtEpochMs() == null || event.createdAtEpochMs().isBlank())
                ? String.valueOf(Instant.now().toEpochMilli())
                : event.createdAtEpochMs();
        item.put("timestamp", AttributeValue.builder().s(timestamp).build());

        if (event.attachment() != null) {
            String attachmentJson = objectMapper.writeValueAsString(event.attachment());
            putIfNotBlank(item, "attachment", attachmentJson);
        }

        if (item.isEmpty()) {
            log.warn("Skipping empty DynamoDB chat item for event={}", event);
            return;
        }

        dynamoDbClient.putItem(PutItemRequest.builder()
                .tableName(CollaborationConstants.TABLE_CHAT_MESSAGES)
                .item(item)
                .build());
    }

    private void putIfNotBlank(Map<String, AttributeValue> item, String key, String value) {
        if (value != null && !value.isBlank()) {
            item.put(key, AttributeValue.builder().s(value).build());
        }
    }

    private List<String> getActiveConnectionIds(String noteId) {
        QueryResponse response = dynamoDbClient.query(QueryRequest.builder()
                .tableName(CollaborationConstants.TABLE_WS_CONNECTIONS)
                .keyConditionExpression("noteId = :noteId")
                .expressionAttributeValues(Map.of(
                        ":noteId", AttributeValue.builder().s(noteId).build()
                ))
                .build());

        return response.items().stream()
                .map(item -> item.get("connectionId"))
                .filter(av -> av != null && av.s() != null && !av.s().isBlank())
                .map(AttributeValue::s)
                .toList();
    }

    private void broadcastToRoom(String noteId, NoteChatMessageDto event, String excludeConnectionId) {
        List<String> connectionIds = getActiveConnectionIds(noteId);
        if (connectionIds.isEmpty()) {
            log.info("No active WS connections for noteId={}", noteId);
            return;
        }

        log.info("WS Broadcast started | noteId={} | connections={}", noteId, connectionIds.size());

        String payload;
        try {
            payload = objectMapper.writeValueAsString(event);
        } catch (Exception ex) {
            log.error("Failed to serialize WS broadcast payload | noteId={}", noteId, ex);
            throw new CollaborationServiceException("BROADCAST_SERIALIZE_ERROR",
                    "Failed to serialize chat broadcast payload", ex);
        }

        SdkBytes payloadBytes = SdkBytes.fromUtf8String(payload);

        for (String connectionId : connectionIds) {
            if (connectionId.isBlank()) {
                continue;
            }
            if (excludeConnectionId != null && !excludeConnectionId.isBlank() && connectionId.equals(excludeConnectionId)) {
                continue;
            }

            try {
                wsClient.postToConnection(PostToConnectionRequest.builder()
                        .connectionId(connectionId)
                        .data(payloadBytes)
                        .build());

                log.debug("WS message sent | noteId={} | connectionId={}", noteId, connectionId);
            } catch (GoneException ex) {
                log.warn("Removing gone WS connection (410) | noteId={} | connectionId={}", noteId, connectionId);
                cleanupStaleConnection(noteId, connectionId);
            } catch (ApiGatewayManagementApiException ex) {
                if (isStaleOrInvalidConnection(ex)) {
                    log.warn("Removing invalid/stale WS connection | noteId={} | connectionId={} | status={} | reason={}",
                            noteId, connectionId, ex.statusCode(), ex.getMessage());
                    cleanupStaleConnection(noteId, connectionId);
                } else {
                    log.error("WS broadcast failed | noteId={} | connectionId={}", noteId, connectionId, ex);
                    throw new CollaborationServiceException("BROADCAST_SERIALIZE_ERROR",
                            "Failed to serialize chat broadcast payload", ex);
                }
            } catch (Exception ex) {
                log.error("Unexpected WS broadcast error | noteId={} | connectionId={}", noteId, connectionId, ex);
                throw new CollaborationServiceException("BROADCAST_SERIALIZE_ERROR",
                        "Failed to serialize chat broadcast payload", ex);
            }
        }
    }

    private boolean isStaleOrInvalidConnection(ApiGatewayManagementApiException ex) {
        if (ex.statusCode() == 410) {
            return true;
        }
        String errorCode = (ex.awsErrorDetails() != null) ? ex.awsErrorDetails().errorCode() : null;
        String message = ex.getMessage();
        return "GoneException".equalsIgnoreCase(errorCode)
                || "Invalid connectionId".equalsIgnoreCase(errorCode)
                || (message != null && (message.contains("Invalid connectionId") || message.contains("Gone")));
    }

    private void cleanupStaleConnection(String noteId, String connectionId) {
        try {
            removeConnection(noteId, connectionId);
        } catch (Exception ex) {
            log.warn("Failed to cleanup stale connection | noteId={} | connectionId={}", noteId, connectionId, ex);
        }
    }

    public List<NoteChatMessageDto> getHistory(String noteId) {
        QueryResponse response = dynamoDbClient.query(QueryRequest.builder()
                .tableName(CollaborationConstants.TABLE_CHAT_MESSAGES)
                .keyConditionExpression("noteId = :noteId")
                .expressionAttributeValues(Map.of(":noteId", AttributeValue.builder().s(noteId).build()))
                .scanIndexForward(true)
                .build());

        return response.items().stream().map(item -> {
            AttachmentMetadataDto attachment = null;
            if (item.containsKey("attachment")) {
                try {
                    AttachmentMetadataDto saved = objectMapper.readValue(
                            item.get("attachment").s(), AttachmentMetadataDto.class);
                    attachment = saved.withDownloadUrl(generatePresignedDownloadUrl(saved.objectKey()));
                } catch (Exception ex) {
                    log.warn("Attachment deserialization failed for noteId={}", noteId, ex);
                }
            }

            return new NoteChatMessageDto(
                    item.containsKey("eventId") ? item.get("eventId").s() : "",
                    null,
                    item.get("noteId").s(),
                    item.get("senderId").s(),
                    item.get("message").s(),
                    attachment,
                    item.get("timestamp").s()
            );
        }).toList();
    }

    public void registerConnection(String noteId, String connectionId) {
        dynamoDbClient.putItem(
                PutItemRequest.builder()
                        .tableName(CollaborationConstants.TABLE_WS_CONNECTIONS)
                        .item(Map.of(
                                "noteId", AttributeValue.builder().s(noteId).build(),
                                "connectionId", AttributeValue.builder().s(connectionId).build()
                        ))
                        .build()
        );

        log.info("WS connection registered | noteId={} | connectionId={}",
                noteId, connectionId);
    }

    public void removeConnection(String noteId, String connectionId) {
        dynamoDbClient.deleteItem(DeleteItemRequest.builder()
                .tableName(CollaborationConstants.TABLE_WS_CONNECTIONS)
                .key(Map.of(
                        "noteId", AttributeValue.builder().s(noteId).build(),
                        "connectionId", AttributeValue.builder().s(connectionId).build()
                ))
                .build());
    }

    private String generatePresignedDownloadUrl(String objectKey) {
        GetObjectRequest getReq = GetObjectRequest.builder()
                .bucket(bucketName)
                .key(objectKey)
                .build();

        GetObjectPresignRequest presignReq = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofHours(CollaborationConstants.PRESIGNED_DOWNLOAD_EXPIRY_HOURS))
                .getObjectRequest(getReq)
                .build();

        return s3Presigner.presignGetObject(presignReq).url().toString();
    }
}