package com.daily_notes.notes.collaboration.service;

import com.daily_notes.notes.collaboration.constants.CollaborationConstants;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

@Service
public class NoteChatEventProducer {

    private static final Logger log = LoggerFactory.getLogger(NoteChatEventProducer.class);

    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    public NoteChatEventProducer(KafkaTemplate<String, String> kafkaTemplate, ObjectMapper objectMapper) {
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
    }

    public void publishChatEvent(NoteChatMessageDto payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            ProducerRecord<String, String> record = new ProducerRecord<>(
                    CollaborationConstants.TOPIC_NOTE_CHAT_EVENTS,
                    payload.noteId(),
                    json
            );

            if (payload.correlationId() != null) {
                record.headers().add(
                        CollaborationConstants.HEADER_CORRELATION_ID,
                        payload.correlationId().getBytes(StandardCharsets.UTF_8)
                );
            }

            kafkaTemplate.send(record)
                    .get(CollaborationConstants.KAFKA_PUBLISH_TIMEOUT_SECONDS, TimeUnit.SECONDS);

            log.info("Published note chat event | eventId={} noteId={} senderId={}",
                    payload.eventId(), payload.noteId(), payload.senderId());

        } catch (Exception ex) {
            log.error("Kafka publish failed | noteId={}", payload.noteId(), ex);
            throw new CollaborationServiceException("KAFKA_PUBLISH_ERROR", "Failed to publish chat event", ex);
        }
    }
}
