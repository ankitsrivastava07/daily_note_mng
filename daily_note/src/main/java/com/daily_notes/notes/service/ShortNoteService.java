package com.daily_notes.notes.service;

import com.daily_notes.notes.dto.CreateShortNoteDto;
import com.daily_notes.notes.dto.UpdateShortNoteDto;
import com.daily_notes.notes.entity.ShortNoteEntity;
import com.daily_notes.notes.records.ApiResponse;
import org.apache.kafka.shaded.com.google.protobuf.Api;
import software.amazon.awssdk.enhanced.dynamodb.model.Page;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.Map;

public interface ShortNoteService {

    ApiResponse createShortNote(CreateShortNoteDto createShortNoteDto) throws Exception;

    Page<ShortNoteEntity> getAllShortNotes(String userId, Integer limit, Map<String, AttributeValue> attributeValueMap);

    ApiResponse deleteShortNoteById(String userId, String noteId, Boolean attachment);

    ApiResponse updateShortNote(UpdateShortNoteDto updateShortNoteDto)
            throws Exception;

    ApiResponse getShortNoteById(String userId, String shortNoteId);

    ApiResponse handleShortNoteUpdateRequest(String userId, String noteId, Integer attachement);
}
