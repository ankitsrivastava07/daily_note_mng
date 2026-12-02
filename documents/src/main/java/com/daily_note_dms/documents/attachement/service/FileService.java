package com.daily_note_dms.documents.attachement.service;

import com.daily_note_dms.documents.attachement.dto.FileDeleteRequest;
import com.daily_note_dms.documents.dto.ApiResponse;
import com.daily_note_dms.documents.dto.CreatePresignedUrlRequest;
import com.daily_note_dms.documents.dto.DmsFileResponse;
import com.daily_note_dms.documents.service.S3Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.stream.Collectors;

import static com.daily_note_dms.documents.utillity.DMSConstant.SUCCESS;

@Service
public class FileService {

    private final S3Service s3Service;
    private final Logger logger = LoggerFactory.getLogger(this.getClass());

    public FileService(S3Service s3Service) {
        this.s3Service = s3Service;
    }

    /*    @Bulkhead(
                name = "DMS_S3_URL_PRESIGNED_GENERATE",
                type = Bulkhead.Type.SEMAPHORE,
                fallbackMethod = "createDocumentUploadPresignedURLFallback"
        )*/

    public ApiResponse getPresignedURL(String referenceId,
                                       String contentType,
                                       List<String> fileName,
                                       String userId) {
        if (fileName.size() > 3)
            throw new IllegalArgumentException("Maximum 3 files are allowed.");

        if (fileName.isEmpty()) {
            return new ApiResponse()
                    .status(Boolean.TRUE)
                    .message(SUCCESS);
        }

        List<String> presignedURL = fileName
                .stream()
                .map(e -> s3Service
                        .createPresignedURL(new CreatePresignedUrlRequest(e,
                                contentType, null, referenceId, userId)))
                .collect(Collectors.toList());

        return new ApiResponse()
                .data(presignedURL)
                .status(Boolean.TRUE)
                .message(SUCCESS);
    }

    public ApiResponse getAllDocumentByReferenceId(String referenceId, String userId) {
        List<DmsFileResponse> response = s3Service.getAllDocumentByReferenceId(referenceId, userId);
        return new ApiResponse(
                "Documents fetched successfully",
                true,
                response,
                new ArrayList<>()
        );
    }

    @Async
    public void handleDeleteAttachmentById(String referenceId,
                                           FileDeleteRequest fileDeleteRequest) {
        logger.info("Delete File by reference id {} and file Object Key {}",
                referenceId, fileDeleteRequest.getObjectKey());
        s3Service.deleteFileFromS3(referenceId,
                fileDeleteRequest.getObjectKey());
    }
}
