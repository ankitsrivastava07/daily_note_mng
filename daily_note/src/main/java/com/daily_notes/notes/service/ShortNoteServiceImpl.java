package com.daily_notes.notes.service;

import com.daily_notes.notes.dao.ShortNoteDao;
import com.daily_notes.notes.dto.CreateShortNoteDto;
import com.daily_notes.notes.dto.ShortNoteDto;
import com.daily_notes.notes.dto.UpdateShortNoteDto;
import com.daily_notes.notes.entity.ShortNoteEntity;
import com.daily_notes.notes.exceptions.exception.ShortEntityAlreadyExistException;
import com.daily_notes.notes.exceptions.exception.ShortEntityNotFoundException;
import com.daily_notes.notes.mapper.CustomMapper;
import com.daily_notes.notes.records.ApiResponse;
import com.daily_notes.notes.utility.constant.ApiResponseConstant;
import com.daily_notes.notes.utility.constant.TokenUtil;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.enhanced.dynamodb.model.Page;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.time.Instant;
import java.util.*;

@Service
public class ShortNoteServiceImpl implements ShortNoteService {

    private final ShortNoteDao shortNoteDao;
    private final Logger logger = LoggerFactory.getLogger(ShortNoteServiceImpl.class);
    private final KafkaTemplate<String, String> kafkaTemplate;
    @Value("${kafka.short-note-delete-event-topic-name}")
    private String shortNoteDeleteEventTopicName;

    private ObjectMapper objectMapper;

    public ShortNoteServiceImpl(ShortNoteDao shortNoteDao,
                                KafkaTemplate<String, String> kafkaTemplate, ObjectMapper objectMapper) {
        this.shortNoteDao = shortNoteDao;
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    public ApiResponse createShortNote(
            CreateShortNoteDto createShortNoteDto) {
        logger.info("Creating short note for userId: {}",
                createShortNoteDto.userId());

        String userId = createShortNoteDto.userId();
        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("userId is required to create a short note");
        }

        String title = createShortNoteDto.title();
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title is required to create a short note");
        }

        if ((createShortNoteDto.content()) == null || createShortNoteDto.content().isBlank()) {
            throw new IllegalArgumentException("Content is required to create short note.");
        }

        ShortNoteEntity entity =
                CustomMapper.mapToEntity(
                        createShortNoteDto,
                        ShortNoteEntity.class
                );
        entity.setUserId(userId.trim());
        Instant createdAt = Instant.now();
        entity.setCreatedAt(createdAt);
        entity.setUpdateAt(createdAt);
        entity.setAttachement(createShortNoteDto.attachement() == null ? 0
                : createShortNoteDto.attachement());
        entity.setCategoryType(createShortNoteDto.categoryType());
        String token = TokenUtil.generateToken(
                createShortNoteDto.userId(),
                createShortNoteDto.title()
        );

        if (shortNoteDao.findByHashToken(
                createShortNoteDto.userId(), token) != null) {
            throw new ShortEntityAlreadyExistException(
                    "You already have a short note with this title. " +
                            "Please choose a different title."
            );
        }

        entity.setUniqueToken(token);
        logger.info(
                "SHORT_NOTE_CREATED userId={} noteId={} createdAt={}",
                entity.getUserId(),
                entity.getId(),
                entity.getCreatedAt()
        );
        entity = shortNoteDao.createShortNote(entity);

        return new ApiResponse()
                .success(Boolean.TRUE)
                .data(entity)
                .message(ApiResponseConstant.API_RESPONSE_SUCCESS);
    }

    @Override
    public ApiResponse updateShortNote(
            UpdateShortNoteDto updateShortNoteDto) throws Exception {
        logger.info("Updating short note for userId: {}, noteId: {}",
                updateShortNoteDto.userId(),
                updateShortNoteDto.id());

        ShortNoteEntity entity = shortNoteDao.getShortNoteById(
                updateShortNoteDto.userId(),
                updateShortNoteDto.id()
        );

        if (entity == null) {
            throw new ShortEntityNotFoundException(
                    "Short note not found."
            );
        }

        // Update only user-editable fields
        entity.setCategoryId(updateShortNoteDto.categoryId());
        entity.setTitle(updateShortNoteDto.title());
        entity.setContent(updateShortNoteDto.content());

        entity.setUpdateAt(Instant.now());
        entity = shortNoteDao.updateShortNote(entity);

        logger.info(
                "SHORT_NOTE_UPDATED userId={} noteId={}",
                entity.getUserId(),
                entity.getId()
        );

        return new ApiResponse()
                .success(Boolean.TRUE)
                .data(entity)
                .message("Short note updated successfully");
    }

    @Override
    public ApiResponse getShortNoteById(String userId, String shortNoteId) {
        logger.info("Fetching short note with shortNoteId: {}, userId: {}", shortNoteId, userId);
        ShortNoteEntity shortNote =
                shortNoteDao.getShortNoteById(userId, shortNoteId);
        if (shortNote == null) {
            logger.info("Short Entity Not Found for id: {}, userId: {}", shortNoteId, userId);
            throw new ShortEntityNotFoundException("Short note not found.");
        }

        ShortNoteDto shortNoteDto = new ShortNoteDto();
        shortNoteDto.setContent(shortNote.getContent());
        shortNoteDto.setTitle(shortNote.getTitle());
        shortNoteDto.setCreatedAt(shortNote.getCreatedAt());

        shortNoteDto.setNumberOfAttachments(shortNote.getAttachement());
        return new ApiResponse()
                .success(Boolean.TRUE)
                .message(ApiResponseConstant.API_RESPONSE_SUCCESS)
                .data(shortNoteDto);
    }

    @Override
    public Page<ShortNoteEntity> getAllShortNotes(String userId, Integer limit, Map<String, AttributeValue> attributeValueMap) {
        logger.info("Fetching all short notes for userId: {}, " +
                "limit: {}, " +
                "attributeValueMap: {}", userId, limit, attributeValueMap);
        return shortNoteDao.getAllShortNotes(userId, limit, attributeValueMap);
    }

    @Override
    public ApiResponse deleteShortNoteById(String userId, String noteId, Boolean attachment) {
        logger.info("Deleting short note with noteId: {}, userId: {}", noteId, userId);
        shortNoteDao.deleteShortNoteById(userId, noteId);
        if (attachment)
            try {
                Map<String, String> payload = new HashMap<>();
                payload.put("refId", noteId);
                payload.put("userId", userId);
                kafkaTemplate.send(shortNoteDeleteEventTopicName, objectMapper.writeValueAsString(payload));
            } catch (JsonProcessingException exp) {
                logger.error("Error occurred while sending delete event for short note: {}", noteId, exp);
                throw new IllegalArgumentException("Invalid json exception " + exp.getMessage());
            }
        return new ApiResponse()
                .success(Boolean.TRUE)
                .message("Short note deleted successfully");
    }

    @Override
    public ApiResponse handleShortNoteUpdateRequest(String userId, String noteId, Integer attachment) {
        logger.info("Short Entity Update Request for id: {}, userId: {}", noteId, userId);

        ShortNoteEntity shortNote =
                shortNoteDao.getShortNoteById(userId, noteId);
        if (shortNote == null) {
            logger.info("Short Entity Not Found for id: {}, userId: {}", noteId, userId);
            throw new ShortEntityNotFoundException("Short note not found.");
        }
        shortNote.setAttachement(attachment);
        shortNoteDao.updateShortNote(shortNote);
        return new ApiResponse()
                .data(shortNote)
                .message("Successfully process")
                .success(Boolean.TRUE);
    }
}
