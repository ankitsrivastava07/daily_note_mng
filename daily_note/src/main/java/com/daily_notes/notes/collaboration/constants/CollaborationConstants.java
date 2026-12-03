package com.daily_notes.notes.collaboration.constants;

public final class CollaborationConstants {
    private CollaborationConstants() {
    }

    public static final String TOPIC_NOTE_CHAT_EVENTS = "dnm.collaboration.note-chat.v1";
    public static final String HEADER_CORRELATION_ID = "X-Correlation-Id";
    public static final int KAFKA_PUBLISH_TIMEOUT_SECONDS = 5;
    public static final int PRESIGNED_DOWNLOAD_EXPIRY_HOURS = 2;

    public static final String TABLE_WS_CONNECTIONS =
            "dnm_note_ws_connections";

    public static final String TABLE_CHAT_MESSAGES =
            "dnm_note_chat_messages";
}
