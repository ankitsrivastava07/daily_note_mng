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
import software.amazon.awssdk.services.apigatewaymanagementapi.model.GoneException;
import software.amazon.awssdk.services.apigatewaymanagementapi.model.PostToConnectionRequest;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.*;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.nio.charset.StandardCharsets;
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

            String broadcastJson = objectMapper.writeValueAsString(outboundEvent);
            broadcastToRoom(event.noteId(), broadcastJson);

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

        String timestamp = (event.createdAtEpochMs() == null || String.valueOf(event.createdAtEpochMs()).isBlank())
                ? String.valueOf(Instant.now().toEpochMilli())
                : String.valueOf(event.createdAtEpochMs());

        item.put("timestamp", AttributeValue.builder().s(timestamp).build());
        if (event.attachment() != null) {
            String attachmentJson = objectMapper.writeValueAsString(event.attachment());
            if (attachmentJson != null && !attachmentJson.isBlank()) {
                item.put("attachment", AttributeValue.builder().s(attachmentJson).build());
            }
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

    private void broadcastToRoom(String noteId, String jsonPayload) {

        QueryResponse response = dynamoDbClient.query(
                QueryRequest.builder()
                        .tableName(CollaborationConstants.TABLE_WS_CONNECTIONS)
                        .keyConditionExpression("noteId = :noteId")
                        .expressionAttributeValues(Map.of(
                                ":noteId",
                                AttributeValue.builder().s(noteId).build()
                        ))
                        .build()
        );

        log.info("WS Broadcast started | noteId={} | connections={}",
                noteId, response.count());

        for (Map<String, AttributeValue> row : response.items()) {

            String connectionId = row.get("connectionId").s();

            try {
                wsClient.postToConnection(
                        PostToConnectionRequest.builder()
                                .connectionId(connectionId)
                                .data(SdkBytes.fromString(
                                        jsonPayload,
                                        StandardCharsets.UTF_8
                                ))
                                .build()
                );

                log.info("WS message delivered | noteId={} | connectionId={}",
                        noteId, connectionId);

            } catch (GoneException ex) {

                log.warn("Stale WS connection | noteId={} | connectionId={}",
                        noteId, connectionId);

                removeConnection(noteId, connectionId);

            } catch (Exception ex) {

                log.error("WS broadcast failed | noteId={} | connectionId={}",
                        noteId, connectionId, ex);

                throw ex;
            }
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
