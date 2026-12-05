package com.daily_notes.notes.collaboration.kafka.producer;

import com.daily_notes.notes.collaboration.constants.CollaborationConstants;
import com.daily_notes.notes.collaboration.dto.NoteChatMessageDto;
import com.daily_notes.notes.collaboration.exception.CollaborationServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.clients.producer.RecordMetadata;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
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
        if (payload == null) {
            log.warn("Skipped chat publish: payload is null");
            return;
        }

        try {
            String json = objectMapper.writeValueAsString(payload);
            ProducerRecord<String, String> record = new ProducerRecord<>(
                    CollaborationConstants.TOPIC_NOTE_CHAT_EVENTS,
                    payload.getNoteId(),
                    json
            );

            if (payload.getCorrelationId() != null) {
                record.headers().add(
                        CollaborationConstants.HEADER_CORRELATION_ID,
                        payload.getCorrelationId()
                                .getBytes(StandardCharsets.UTF_8)
                );
            }

            SendResult<String, String> result = kafkaTemplate.send(record)
                    .get(CollaborationConstants.KAFKA_PUBLISH_TIMEOUT_SECONDS, TimeUnit.SECONDS);

            RecordMetadata meta = result != null ? result.getRecordMetadata() : null;
            log.info("Published note chat event | eventId={} correlationId={} noteId={} senderId={} partition={} offset={}",
                    payload.getEventId(),
                    payload.getCorrelationId(),
                    payload.getNoteId(),
                    payload.getSenderId(),
                    meta != null ? meta.partition() : -1,
                    meta != null ? meta.offset() : -1L);

        } catch (Exception ex) {
            log.error("Kafka publish failed | " +
                            "eventId={} correlationId={} noteId={} senderId={}",
                    payload.getEventId(), payload.getCorrelationId(), payload.getNoteId(), payload.getSenderId(), ex);
            throw new CollaborationServiceException("KAFKA_PUBLISH_ERROR", "Failed to publish chat event", ex);
        }
    }
}