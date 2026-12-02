package com.daily_note_dms.documents.service;

import com.daily_note_dms.documents.dto.CreatePresignedUrlRequest;
import com.daily_note_dms.documents.dto.DmsFileResponse;

import java.util.List;

public interface S3Service {

    String createPresignedURL(CreatePresignedUrlRequest request);

    List<DmsFileResponse> getAllDocumentByReferenceId(String referenceId, String userId);

    void deleteFileFromS3(String referenceId, String objectKey);
}
