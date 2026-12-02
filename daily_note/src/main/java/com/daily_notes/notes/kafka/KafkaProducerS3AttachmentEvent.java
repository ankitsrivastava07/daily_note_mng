package com.daily_notes.notes.kafka;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class KafkaProducerS3AttachmentEvent {

    @KafkaListener(topics = "short-note-delete-event", groupId = "delete-short-note-group")
    public void deleteAssociatedAttachment(String message) {
        System.out.println("Received noteId for deletion: " + message);
    }
}
