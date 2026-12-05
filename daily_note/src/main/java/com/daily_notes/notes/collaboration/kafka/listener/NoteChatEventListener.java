package com.daily_notes.notes.collaboration.kafka.listener;

import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class NoteChatEventListener {

    private static final Logger log = LoggerFactory.getLogger(NoteChatEventListener.class);

    private final NoteCollaborationService collaborationService;
    private final ObjectMapper objectMapper;

    public NoteChatEventListener(
            NoteCollaborationService collaborationService,
            ObjectMapper objectMapper) {
        this.collaborationService = collaborationService;
        this.objectMapper = objectMapper;
    }

    @KafkaListener(
            topics = "${app.kafka.topics.note-chat:note-chat-events}",
            groupId = "${spring.kafka.consumer.group-id:note-collaboration-group}",
            batch = "true"
    )
    public void onChatEventsBatch(
            @Payload List<String> payloads,
            @Header(KafkaHeaders.RECEIVED_TOPIC) List<String> topics,
            @Header(KafkaHeaders.RECEIVED_PARTITION) List<Integer> partitions,
            @Header(KafkaHeaders.OFFSET) List<Long> offsets) {

        if (payloads == null || payloads.isEmpty()) {
            return;
        }

        for (int i = 0; i < payloads.size(); i++) {
            String rawMessage = payloads.get(i);
            String topic = (topics != null && i < topics.size()) ? topics.get(i) : "unknown";
            Integer partition = (partitions != null && i < partitions.size()) ? partitions.get(i) : -1;
            Long offset = (offsets != null && i < offsets.size()) ? offsets.get(i) : -1L;

            try {
                if (rawMessage == null || rawMessage.isBlank()) {
                    log.warn("Skipped blank chat message | topic={} partition={} offset={}", topic, partition, offset);
                    continue;
                }

                NoteChatMessageDto dto = objectMapper.readValue(rawMessage, NoteChatMessageDto.class);
                collaborationService.processAndBroadcast(dto);

                log.info("Processed chat event | eventId={} correlationId={} noteId={} senderId={} partition={} offset={}",
                        dto.getEventId(),
                        dto.getCorrelationId(),
                        dto.getNoteId(),
                        dto.getSenderId(),
                        partition, offset);

            } catch (Exception ex) {
                log.error("Failed to process chat event | topic={} partition={} offset={}",
                        topic, partition, offset, ex);
                throw new RuntimeException("Failed to process chat Kafka event at offset " + offset, ex);
            }
        }
    }
}