package com.daily_notes.notes.kafka;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class KafkaProducerS3AttachmentEvent {

    @KafkaListener(topics = "", groupId = "")
    public void deleteAttachementById(String noteId) {
    }
}
