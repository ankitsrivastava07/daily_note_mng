package com.daily_note_dms.documents.attachement.service;

import com.daily_note_dms.documents.dao.DocumentDao;
import com.daily_note_dms.documents.dto.ApiResponse;
import com.daily_note_dms.documents.dto.CreatePresignedUrlRequest;
import com.daily_note_dms.documents.dto.DmsFileResponse;
import com.daily_note_dms.documents.dto.DocumentDto;
import com.daily_note_dms.documents.entity.DocumentEntity;
import com.daily_note_dms.documents.service.DmsFileService;
import com.daily_note_dms.documents.service.S3Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static com.daily_note_dms.documents.utillity.DMSConstant.SUCCESS;

@Service
public class FileService {

    private final ApplicationContext applicationContext;
    private final S3FileService s3FileService;
    private final Logger logger = LoggerFactory.getLogger(this.getClass());

    public FileService(S3FileService s3FileService, ApplicationContext applicationContext) {

        this.s3FileService = s3FileService;
        this.applicationContext = applicationContext;
    }

    /*    @Bulkhead(
                name = "DMS_S3_URL_PRESIGNED_GENERATE",
                type = Bulkhead.Type.SEMAPHORE,
                fallbackMethod = "createDocumentUploadPresignedURLFallback"
        )*/
    public ApiResponse saveFile(String noteId,
                                List<DocumentDto> documentDtos) {
        logger.info(" Save Documents are {}", documentDtos);
        
        DocumentDao documentDao = applicationContext.getBean(DocumentDao.class);
        List<String> fileName = new ArrayList<>();
        List<DocumentEntity> list = documentDtos.stream().map(e -> {
            DocumentEntity fileEntity = new DocumentEntity();
            fileEntity.setReferenceId(noteId);
            fileEntity.setFileName(e.getFileName());
            fileEntity.setFileSize(e.getFileSize());
            fileEntity.setContentType(e.getContentType());
            fileEntity.setCreatedAt(LocalDate.now());
            fileEntity.setUserId(e.getUserId());
            fileEntity.setId(String.valueOf(System.nanoTime() + 1));
            fileName.add(e.getFileName());
            return fileEntity;
        }).collect(Collectors.toList());
        documentDao.saveDocument(list);
        return new ApiResponse()
                .message("Successfully saved")
                .status(Boolean.TRUE);
    }

    public ApiResponse getPresignedURL(String referenceId, String contentType, List<String> fileName) {
        if (fileName.size() > 3)
            throw new IllegalArgumentException("Maximum 3 files are allowed.");

        if (fileName.isEmpty()) {
            return new ApiResponse()
                    .status(Boolean.TRUE)
                    .message(SUCCESS);
        }

        List<String> presignedURL = fileName
                .stream()
                .map(e -> s3FileService
                        .createPresignedURL(new CreatePresignedUrlRequest(e,
                                contentType, null, referenceId)))
                .collect(Collectors.toList());

        return new ApiResponse()
                .data(presignedURL)
                .status(Boolean.TRUE)
                .message(SUCCESS);
    }

    public ApiResponse getAllDocumentByNoteId(String referenceId) {
        List<DmsFileResponse> response = s3FileService.getAllFiles(referenceId);
        return new ApiResponse(
                "Documents fetched successfully",
                true,
                response,
                new ArrayList<>()
        );
    }
}
