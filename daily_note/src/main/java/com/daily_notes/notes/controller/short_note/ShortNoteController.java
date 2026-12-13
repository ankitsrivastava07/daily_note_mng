package com.daily_notes.notes.controller.short_note;

import com.daily_notes.notes.dto.CreateShortNoteDto;
import com.daily_notes.notes.records.ApiResponse;
import com.daily_notes.notes.service.ShortNoteService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/short-note")
public class ShortNoteController {
    private final ShortNoteService shortNoteService;

    public ShortNoteController(ShortNoteService shortNoteService) {
        this.shortNoteService = shortNoteService;
    }

    @PostMapping("/create")
    public ResponseEntity<?> createNote(
            @RequestBody CreateShortNoteDto createShortNoteDto) throws Exception {
        return new ResponseEntity<>(shortNoteService.createShortNote(createShortNoteDto),
                HttpStatus.CREATED);
    }

    @GetMapping("/{shortNoteId}")
    public ResponseEntity<?> getShortNoteById(@RequestHeader String userId,
                                              @PathVariable String shortNoteId) {
        return new ResponseEntity<>(shortNoteService.getShortNoteById(userId, shortNoteId), HttpStatus.OK);
    }

    @GetMapping(produces = "application/json")
    public ResponseEntity<?> getAllShortNotes(
            @RequestHeader String userId,
            @RequestParam(defaultValue = "10") Integer limit,
            @RequestParam(required = false) String lastKey) {
        Map<String, AttributeValue> decodedKey = null;
        if (lastKey != null && !lastKey.isEmpty()) {
            try {

                Map<String, String> rawMap = new ObjectMapper()
                        .readValue(lastKey,
                                new TypeReference<Map<String, String>>() {
                                });
                decodedKey = new HashMap<>();
                for (Map.Entry<String, String> entry : rawMap.entrySet()) {
                    decodedKey.put(entry.getKey(), AttributeValue.builder().s(entry.getValue()).build());
                }
            } catch (Exception e) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid lastKey format", "success", false));
            }
        }

        var page = shortNoteService.getAllShortNotes(userId, limit, decodedKey);
        Map<String, Object> result = new HashMap<>();
        result.put("items", page.items());
        if (page.lastEvaluatedKey() != null && !page.lastEvaluatedKey().isEmpty()) {
            Map<String, String> serializableKey = new HashMap<>();
            for (Map.Entry<String, AttributeValue> entry : page.lastEvaluatedKey().entrySet()) {
                AttributeValue val = entry.getValue();
                if (val.s() != null) {
                    serializableKey.put(entry.getKey(), val.s());
                } else if (val.n() != null) {
                    serializableKey.put(entry.getKey(), val.n()); // Number type support
                }
            }
            result.put("lastEvaluatedKey", serializableKey);
        } else {
            result.put("lastEvaluatedKey", null);
        }

        return ResponseEntity.ok(Map.of("data", result));
    }

    @PatchMapping("/{shortNoteId}")
    public ResponseEntity<ApiResponse> handleShortNoteUpdateRequest(@RequestHeader String userId,
                                                                    @PathVariable String shortNoteId,
                                                                    @RequestParam Integer attachment) {
        return new ResponseEntity<>(shortNoteService
                .handleShortNoteUpdateRequest(userId, shortNoteId, attachment),
                HttpStatus.OK);
    }

    @DeleteMapping("/{shortNoteId}")
    public ResponseEntity<?> deleteShortNoteById(@RequestHeader String userId,
                                                 @PathVariable String shortNoteId, @RequestParam Boolean attachment) {
        return new ResponseEntity<>(shortNoteService.deleteShortNoteById(userId, shortNoteId, attachment), HttpStatus.OK);
    }
}
