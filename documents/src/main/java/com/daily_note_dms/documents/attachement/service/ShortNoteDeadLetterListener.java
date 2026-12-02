package com.daily_note_dms.documents.attachement.service;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.header.Header;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

@Lazy(false)
@Component
public class ShortNoteDeadLetterListener {

    private static final Logger logger = LoggerFactory.getLogger(ShortNoteDeadLetterListener.class);

    @KafkaListener(topics = "short-note-delete-event.DLT", groupId = "short-note-dlt-group")
    public void onDeadLetter(ConsumerRecord<String, String> record) {
        logger.error("DLT message received topic={} partition={} offset={} reason={}",
                record.topic(), record.partition(), record.offset(),
                header(record, KafkaHeaders.DLT_EXCEPTION_MESSAGE));
        // TODO: yahan alert (email/Slack/metrics) lagao
    }

    private static String header(ConsumerRecord<String, String> record, String name) {
        Header h = record.headers().lastHeader(name);
        return h == null ? "n/a" : new String(h.value(), StandardCharsets.UTF_8);
    }
}