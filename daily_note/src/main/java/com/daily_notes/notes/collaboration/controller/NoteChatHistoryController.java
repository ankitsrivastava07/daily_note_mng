
package com.daily_notes.notes.collaboration.controller;

import com.daily_notes.notes.collaboration.service.NoteCollaborationService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/collaboration/notes")
public class NoteChatHistoryController {

    private final NoteCollaborationService collaborationService;

    public NoteChatHistoryController(
            NoteCollaborationService collaborationService) {
        this.collaborationService = collaborationService;
    }

    @GetMapping("/{noteId}/messages")
    public ResponseEntity<?> getMessages(
            @PathVariable String noteId,
            @RequestParam(defaultValue = "50") int limit) {

        if (limit < 1 || limit > 100) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Limit must be between 1 and 100"));
        }

        return ResponseEntity.ok(
                collaborationService.getChatMessages(noteId, limit)
        );
    }
}
