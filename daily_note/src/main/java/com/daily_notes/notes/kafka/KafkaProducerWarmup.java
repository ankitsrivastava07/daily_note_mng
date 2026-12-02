package com.daily_notes.notes.kafka;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class KafkaProducerWarmup {

    private static final Logger log =
            LoggerFactory.getLogger(KafkaProducerWarmup.class);

    private final KafkaTemplate<String, String> kafkaTemplate;

    @Value("${kafka.short-note-delete-event-topic-name}")
    private String topic;

    public KafkaProducerWarmup(
            KafkaTemplate<String, String> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmUpKafkaProducer() {
        try {
            kafkaTemplate.execute(producer -> {
                producer.partitionsFor(topic);
                return null;
            });

            log.info("Kafka producer initialized successfully");

        } catch (Exception e) {
            log.error("Kafka producer warmup failed", e);
        }
    }
}