package com.daily_note_dms.documents.service;

import com.daily_note_dms.documents.dto.DmsFileResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;

import java.util.List;

@Service
public class DmsFileService {

    private final S3Client s3Client;
    private final String ATTACHEMENT_FOLDER = "attachement/";

    @Value("${aws.s3.bucket-name:null}")
    private String bucketName;

    public DmsFileService(S3Client s3Client) {
        this.s3Client = s3Client;
    }

    public List<DmsFileResponse> getAllFiles(String referenceId) {
        String prefix = ATTACHEMENT_FOLDER + referenceId + "/";
        ListObjectsV2Response response = s3Client.listObjectsV2(
                ListObjectsV2Request.builder()
                        .bucket(bucketName)
                        .prefix(prefix)
                        .maxKeys(3)
                        .build()
        );

        return null;
    }
}
