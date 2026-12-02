package com.daily_note_dms.documents.attachement.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;

@Lazy(false)
@Component
public class ShortNoteEventListener {

    private static final Logger logger = LoggerFactory.getLogger(ShortNoteEventListener.class);
    private static final ObjectMapper mapper = new ObjectMapper();

    private final S3DocumentDeleter deleter;

    public ShortNoteEventListener(S3DocumentDeleter deleter) {
        this.deleter = deleter;
    }

    @KafkaListener(topics = "short-note-delete-event", groupId = "short-note-group")
    public void consumeShortNoteDeleteEvent(String event) {
        logger.info("Received short note delete event: {}", event);
        Map<String, Object> payload;
        try {
            payload = mapper.readValue(event, new TypeReference<Map<String, Object>>() {});
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Malformed delete event", ex);
        }

        String refId = text(payload, "refId");
        String userId = text(payload, "userId");

        logger.info("Delete event received refId={}", refId);
        int deleted = deleter.deleteByRefId(userId, refId);   // fail hone pe exception, Kafka retry/DLQ
        logger.info("Delete event processed refId={} deleted Objects={}", refId, deleted);
    }

    private static String text(Map<String, Object> payload, String key) {
        Object v = payload == null ? null : payload.get(key);
        if (v == null) throw new IllegalArgumentException("Missing field: " + key);
        return v.toString();
    }
}